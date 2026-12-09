import os
import sys
import re
import io
import csv
import requests
import zipfile
import base64
import cv2
import time
import psutil
import GPUtil
import yaml
import socket
import platform
import secrets
from functools import wraps
from itsdangerous import URLSafeTimedSerializer, BadSignature, SignatureExpired
from flask import Flask, Response, jsonify, request, send_file, g
from flask_cors import CORS
from werkzeug.utils import secure_filename
from Smart_cooling_edge_AI.components import model_predictor
from Smart_cooling_edge_AI.dbdata_access.data_logger import (
    collection,
    system_log_collection,
    DB_NAME,
    COLLECTION_NAME,
    log_frame_capture,
    log_system_event,
)
from Smart_cooling_edge_AI.dbdata_access.auth_store import (
    authenticate_user,
    list_users,
    create_user,
    update_user,
    delete_user,
    users_collection,
)
from Smart_cooling_edge_AI.logging.logger import get_logger
from Smart_cooling_edge_AI.pipeline.prediction_pipeline import PredictionPipeline
from Smart_cooling_edge_AI.utils.image_utils import encode_frame_base64

logger = get_logger("FlaskServer")

# Server
app = Flask(__name__)
app.config["SECRET_KEY"] = os.getenv("APP_SECRET_KEY") or secrets.token_hex(32)
# for Demo deploy - Vercel (Frontend) + Local Backend + Cloudflare Tunnel
_extra_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
CORS(
    app,
    origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5000",
        "http://127.0.0.1:5000",
        re.compile(r"^https://.*\.vercel\.app$"),
        *_extra_origins,
    ],
    supports_credentials=True,
)
_token_serializer = URLSafeTimedSerializer(app.config["SECRET_KEY"], salt="thermoedge-auth")
# App start time
START_TIME = time.time()


def _extract_token() -> str | None:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        return auth_header[7:].strip()
    if request.cookies.get("tev_token"):
        return request.cookies.get("tev_token")
    if request.args.get("token"):
        return request.args.get("token")
    return None


def get_current_user() -> dict | None:
    token = _extract_token()
    if not token:
        return None
    try:
        # Max age 7 days (remember me); shorter tokens still verified
        data = _token_serializer.loads(token, max_age=7 * 86400)
        return data
    except (BadSignature, SignatureExpired):
        return None


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"success": False, "error": "Authentication required"}), 401
        g.current_user = user
        return fn(*args, **kwargs)
    return wrapper


def require_admin(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if not user:
            return jsonify({"success": False, "error": "Authentication required"}), 401
        if user.get("role") != "admin":
            return jsonify({"success": False, "error": "Administrator privileges required"}), 403
        g.current_user = user
        return fn(*args, **kwargs)
    return wrapper

# Initialize PredictionPipeline (which internally handles CoolingController & YAML rules from params.yaml)
pipeline = PredictionPipeline()
# Start web UI in Standby Mode by default when params.yaml has webcam index 0
if pipeline.video_source == 0:
    pipeline.video_source = None

# Record server startup event in MongoDB system_logs
log_system_event("INFO", "FlaskServer", "startup", 33, "THERMOEDGEVISION Server initialized & ready", time.strftime("%Y-%m-%d %H:%M:%S"))

def cleanup_temp_file(filepath):
    """Auto-deletes temporary uploaded video files from disk upon stream end or switch."""
    if filepath and isinstance(filepath, str) and ('temp_uploads' in filepath or 'uploads' in filepath) and os.path.exists(filepath):
        try:
            os.remove(filepath)
            logger.info(f"Deleted temp uploaded video file: {filepath}")
        except Exception as e:
            logger.warning(f"Failed to delete temp file {filepath}: {e}")

def is_valid_video_source(source) -> bool:
    """Validates camera indices (e.g. 0), RTSP/HTTP URLs, or existing local file paths."""
    if source is None or source == "":
        return False
    if isinstance(source, int):
        return True
    src_str = str(source).strip()
    if src_str.isdigit() or src_str.startswith(("rtsp://", "http://", "https://")):
        return True
    return os.path.exists(src_str)

def gen_frames():
    cap = None
    current_source = None
    
    try:
        while True:
            # 0. Check if pipeline has no valid video source loaded -> Standby Mode
            if not is_valid_video_source(pipeline.video_source):
                if cap is not None:
                    cap.release()
                    cap = None
                current_source = None

                import numpy as np
                blank_frame = np.zeros((720, 1280, 3), dtype=np.uint8)
                cv2.putText(blank_frame, "THERMOEDGEVISION - STANDBY MODE", (260, 320), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.8, (6, 182, 212), 2, cv2.LINE_AA)
                cv2.putText(blank_frame, "      NO VIDEO SOURCE LOADED. PLEASE UPLOAD A VIDEO STREAM.", (210, 380), 
                            cv2.FONT_HERSHEY_SIMPLEX, 0.55, (160, 175, 200), 1, cv2.LINE_AA)
                ret, buffer = cv2.imencode('.jpg', blank_frame)
                if ret:
                    yield (b'--frame\r\n'
                           b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')
                time.sleep(0.5)
                continue

            # 1. Pipeline source changed or VideoCapture uninitialized -> open video stream
            if cap is None or current_source != pipeline.video_source:
                if cap is not None:
                    cap.release()
                current_source = pipeline.video_source
                cap = cv2.VideoCapture(current_source)

                # Resume playback seamlessly from saved frame position across page navigations!
                saved_frame_pos = getattr(pipeline, 'current_frame_pos', 0)
                if saved_frame_pos > 0 and cap.isOpened():
                    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
                    if total_frames > 0 and saved_frame_pos < total_frames:
                        cap.set(cv2.CAP_PROP_POS_FRAMES, saved_frame_pos)

            if not cap.isOpened():
                import numpy as np
                blank_frame = np.zeros((720, 1280, 3), dtype=np.uint8)
                cv2.putText(blank_frame, "Loading Video / Invalid Source", (350, 360), 
                            cv2.FONT_HERSHEY_SIMPLEX, 1, (0, 255, 255), 2, cv2.LINE_AA)
                ret, buffer = cv2.imencode('.jpg', blank_frame)
                if ret:
                    yield (b'--frame\r\n'
                           b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')
                time.sleep(1)
                continue

            loop_start = time.time()
            success, frame = cap.read()
            if not success:
                # Video reached EOF -> Loop back seamlessly to frame 0
                if isinstance(current_source, str) and os.path.exists(current_source):
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)
                    pipeline.current_frame_pos = 0
                    continue
                else:
                    time.sleep(0.1)
                    continue

            # Update live frame playback position on global pipeline
            try:
                pipeline.current_frame_pos = int(cap.get(cv2.CAP_PROP_POS_FRAMES))
            except Exception:
                pass
            
            # Keep full quality (cap only >1280p frames) for AI inference & snapshot capture
            h, w = frame.shape[:2]
            if w > 1280:
                frame = cv2.resize(frame, (1280, int(h * (1280.0 / w))), interpolation=cv2.INTER_AREA)

            pipeline.process_frame(frame)
            display_frame = pipeline.get_current_display_frame()
            if display_frame is None:
                display_frame = frame

            # Downscale only the MJPEG stream output for faster browser rendering without affecting AI accuracy
            is_render = bool(os.getenv("RENDER"))
            max_stream_w = 720 if is_render else 960
            jpeg_quality = 60 if is_render else 72
            target_frame_dt = 0.10 if is_render else 0.033  # ~10 FPS on Render to keep boxes synced, 30 FPS locally

            dh, dw = display_frame.shape[:2]
            if dw > max_stream_w:
                stream_frame = cv2.resize(display_frame, (max_stream_w, int(dh * (max_stream_w / dw))), interpolation=cv2.INTER_LINEAR)
            else:
                stream_frame = display_frame

            ret, buffer = cv2.imencode('.jpg', stream_frame, [int(cv2.IMWRITE_JPEG_QUALITY), jpeg_quality])
            if ret:
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + buffer.tobytes() + b'\r\n')
            
            # Smart FPS pacing: sleep only if frame finished faster than target interval
            remaining = target_frame_dt - (time.time() - loop_start)
            if remaining > 0.002:
                time.sleep(remaining)
            
    except GeneratorExit:
        # Browser client navigated away or closed tab -> release OpenCV handle ONLY (do NOT delete video file from disk!)
        if cap is not None:
            cap.release()
    except Exception as e:
        logger.error(f"Error in gen_frames: {e}", exc_info=True)
        if cap is not None:
            cap.release()

@app.route('/')
def index():
    return jsonify({"status": "ok", "service": "THERMOEDGEVISION API"})


@app.route('/api/auth/login', methods=['POST'])
def auth_login():
    data = request.json or {}
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    remember_me = bool(data.get("remember_me", False))

    user = authenticate_user(email, password)
    if not user:
        logger.warning(f"Failed login attempt for email: {email}")
        return jsonify({"success": False, "error": "Invalid email or password"}), 401

    token = _token_serializer.dumps(user)
    max_age = (7 * 86400) if remember_me else (12 * 3600)
    logger.info(f"User signed in: {user['email']} ({user['role']})")
    log_system_event("INFO", "FlaskServer", "auth_login", 190, f"User signed in: {user['email']} ({user['role']})", time.strftime("%Y-%m-%d %H:%M:%S"))

    resp = jsonify({"success": True, "token": token, "user": user})
    resp.set_cookie("tev_token", token, max_age=max_age, httponly=True, samesite="Lax")
    return resp


@app.route('/api/auth/logout', methods=['POST'])
def auth_logout():
    resp = jsonify({"success": True, "message": "Logged out"})
    resp.delete_cookie("tev_token")
    return resp


@app.route('/api/auth/me', methods=['GET'])
def auth_me():
    user = get_current_user()
    if not user:
        return jsonify({"authenticated": False}), 401
    return jsonify({"authenticated": True, "user": user})


@app.route('/api/users', methods=['GET'])
@require_admin
def api_list_users():
    return jsonify({
        "success": True,
        "db_connected": users_collection is not None,
        "users": list_users(),
    })


@app.route('/api/users', methods=['POST'])
@require_admin
def api_create_user():
    data = request.json or {}
    name = str(data.get("name", ""))
    email = str(data.get("email", ""))
    password = str(data.get("password", ""))
    role = str(data.get("role", "operator"))

    ok, msg, new_user = create_user(name, email, password, role)
    if not ok:
        return jsonify({"success": False, "error": msg}), 400

    logger.info(f"Admin {g.current_user['email']} created {role} account: {email}")
    log_system_event("INFO", "FlaskServer", "api_create_user", 230, f"Created {role} account: {email}", time.strftime("%Y-%m-%d %H:%M:%S"))
    return jsonify({"success": True, "message": msg, "user": new_user}), 201


@app.route('/api/users/<user_id>', methods=['PUT'])
@require_admin
def api_update_user(user_id):
    data = request.json or {}
    name = str(data.get("name", ""))
    email = str(data.get("email", ""))
    role = str(data.get("role", "operator"))
    password = str(data.get("password", ""))

    ok, msg, updated_user = update_user(user_id, name, email, role, password)
    if not ok:
        return jsonify({"success": False, "error": msg}), 400

    logger.info(f"Admin {g.current_user['email']} updated user {email} ({role})")
    log_system_event("INFO", "FlaskServer", "api_update_user", 252, f"Updated user account: {email} ({role})", time.strftime("%Y-%m-%d %H:%M:%S"))
    return jsonify({"success": True, "message": msg, "user": updated_user})


@app.route('/api/users/<user_id>', methods=['DELETE'])
@require_admin
def api_delete_user(user_id):
    ok, msg = delete_user(user_id, g.current_user.get("id", ""))
    if not ok:
        return jsonify({"success": False, "error": msg}), 400
    logger.info(f"Admin {g.current_user['email']} deleted user {user_id}")
    log_system_event("INFO", "FlaskServer", "api_delete_user", 242, f"Deleted user account {user_id}", time.strftime("%Y-%m-%d %H:%M:%S"))
    return jsonify({"success": True, "message": msg})


@app.route('/video_feed')
@require_auth
def video_feed():
    return Response(gen_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/api/upload_video', methods=['POST'])
@require_auth
def upload_video():
    if 'video' not in request.files:
        return jsonify({"error": "No video file provided"}), 400
    
    file = request.files['video']
    if file.filename == '':
        return jsonify({"error": "No selected file"}), 400
    
    filename = secure_filename(file.filename)
    upload_dir = app.config.get('UPLOAD_FOLDER', 'temp_uploads')
    os.makedirs(upload_dir, exist_ok=True)

    # Cleanup previous temp video if any
    old_source = getattr(pipeline, 'video_source', None)
    if old_source and ('temp_uploads' in str(old_source) or 'uploads' in str(old_source)):
        cleanup_temp_file(old_source)

    filepath = os.path.join(upload_dir, filename)
    file.save(filepath)
    
    pipeline.reset_state()
    pipeline.video_source = filepath
    pipeline.current_frame_pos = 0
    logger.info(f"Switched video stream to uploaded file: {filename}")
    log_system_event("INFO", "FlaskServer", "upload_video", 180, f"Switched video stream to {filename}", time.strftime("%Y-%m-%d %H:%M:%S"))
    return jsonify({"success": True, "message": f"Successfully switched stream to {filename}", "filename": filename})


@app.route('/api/set_video_url', methods=['POST'])
@require_auth
def set_video_url():
    """Loads a video stream from a direct HTTP(S) video link or RTSP stream URL."""
    data = request.get_json(silent=True) or {}
    url = (data.get("url") or "").strip()
    if not url:
        return jsonify({"success": False, "error": "Please provide a video URL"}), 400
    if not url.lower().startswith(("http://", "https://", "rtsp://")):
        return jsonify({"success": False, "error": "URL must start with http://, https://, or rtsp://"}), 400

    # Cleanup previous temp video if any
    old_source = getattr(pipeline, 'video_source', None)
    if old_source and ('temp_uploads' in str(old_source) or 'uploads' in str(old_source)):
        cleanup_temp_file(old_source)

    # Direct RTSP live stream
    if url.lower().startswith("rtsp://"):
        pipeline.reset_state()
        pipeline.video_source = url
        pipeline.current_frame_pos = 0
        logger.info(f"Switched video stream to RTSP URL: {url}")
        log_system_event("INFO", "FlaskServer", "set_video_url", 395, f"Switched video stream to RTSP URL", time.strftime("%Y-%m-%d %H:%M:%S"))
        return jsonify({"success": True, "message": "Connected to RTSP stream", "source": url})

    # HTTP/HTTPS direct video file: download server-to-server into temp_uploads for smooth looping
    upload_dir = app.config.get('UPLOAD_FOLDER', 'temp_uploads')
    os.makedirs(upload_dir, exist_ok=True)

    url_path = url.split("?")[0].rstrip("/")
    raw_name = os.path.basename(url_path) or f"url_stream_{int(time.time())}.mp4"
    if not os.path.splitext(raw_name)[1]:
        raw_name += ".mp4"
    filename = secure_filename(f"url_{int(time.time())}_{raw_name}")
    filepath = os.path.join(upload_dir, filename)

    max_bytes = 150 * 1024 * 1024  # 150 MB safety cap
    downloaded = 0
    try:
        with requests.get(
            url,
            stream=True,
            timeout=60,
            allow_redirects=True,
            headers={"User-Agent": "THERMOEDGEVISION/1.0"},
        ) as resp:
            if resp.status_code >= 400:
                return jsonify({"success": False, "error": f"Failed to fetch video URL (HTTP {resp.status_code})"}), 400

            content_type = (resp.headers.get("Content-Type") or "").lower()
            if "text/html" in content_type:
                return jsonify({"success": False, "error": "URL returned a webpage instead of a direct video file (.mp4)"}), 400

            with open(filepath, "wb") as f:
                for chunk in resp.iter_content(chunk_size=1024 * 256):
                    if not chunk:
                        continue
                    downloaded += len(chunk)
                    if downloaded > max_bytes:
                        f.close()
                        cleanup_temp_file(filepath)
                        return jsonify({"success": False, "error": "Remote video exceeds 150 MB limit"}), 400
                    f.write(chunk)

        # Verify OpenCV can actually decode the downloaded file
        test_cap = cv2.VideoCapture(filepath)
        can_open = test_cap.isOpened()
        test_cap.release()
        if not can_open or downloaded == 0:
            cleanup_temp_file(filepath)
            return jsonify({"success": False, "error": "Downloaded file is not a valid readable video. Use a direct .mp4 link."}), 400

        pipeline.reset_state()
        pipeline.video_source = filepath
        pipeline.current_frame_pos = 0
        logger.info(f"Switched video stream to remote URL ({downloaded / (1024*1024):.1f} MB): {filename}")
        log_system_event("INFO", "FlaskServer", "set_video_url", 440, f"Switched video stream from URL ({filename})", time.strftime("%Y-%m-%d %H:%M:%S"))
        return jsonify({
            "success": True,
            "message": f"Stream loaded from URL ({downloaded / (1024*1024):.1f} MB)",
            "filename": filename,
        })
    except requests.RequestException as e:
        cleanup_temp_file(filepath)
        logger.error(f"Error downloading video URL: {e}")
        return jsonify({"success": False, "error": f"Could not download video from URL: {str(e)}"}), 400
    except Exception as e:
        cleanup_temp_file(filepath)
        logger.error(f"Unexpected error in set_video_url: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/stop_stream', methods=['POST'])
@require_auth
def stop_stream():
    old_source = getattr(pipeline, 'video_source', None)
    pipeline.video_source = None
    pipeline.current_frame_pos = 0
    pipeline.reset_state()
    if old_source:
        cleanup_temp_file(old_source)
    logger.info("Video stream stopped by user.")
    log_system_event("INFO", "FlaskServer", "stop_stream", 195, "Video stream stopped and temp video deleted", time.strftime("%Y-%m-%d %H:%M:%S"))
    return jsonify({"success": True, "message": "Stream stopped and temp video deleted."})


@app.route('/api/capture_frame', methods=['POST'])
@require_auth
def capture_frame():
    """Manually captures the current annotated frame and stores it in MongoDB Atlas."""
    if not is_valid_video_source(getattr(pipeline, 'video_source', None)):
        return jsonify({"success": False, "error": "No active video stream to capture."}), 400

    frame = pipeline.get_current_display_frame()
    if frame is None:
        return jsonify({"success": False, "error": "No frame available yet. Try again in a moment."}), 400

    try:
        _, person_count = pipeline.get_latest_results()
        hvac_data = pipeline.cooling_controller.regulate_cooling_system(person_count)
        b64_img, ts = encode_frame_base64(frame)
        if not b64_img:
            return jsonify({"success": False, "error": "Failed to encode snapshot image."}), 500

        saved = log_frame_capture(person_count, hvac_data, b64_img, ts)
        if not saved:
            return jsonify({"success": False, "error": "MongoDB is offline or failed to save snapshot."}), 500

        log_system_event("INFO", "FlaskServer", "capture_frame", 218, f"Manual snapshot captured (Students: {person_count})", ts)
        return jsonify({
            "success": True,
            "message": f"Snapshot saved to MongoDB Atlas (Students: {person_count})",
            "timestamp": ts,
            "student_count": person_count
        })
    except Exception as e:
        logger.error(f"Error capturing snapshot: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500

def _get_memory_stats_gb() -> tuple[float, float]:
    """Returns (used_gb, total_gb), honoring Linux container cgroup limits when present."""
    host_mem = psutil.virtual_memory()
    if sys.platform.startswith("linux"):
        cgroup_pairs = [
            ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory.current"),
            ("/sys/fs/cgroup/memory/memory.limit_in_bytes", "/sys/fs/cgroup/memory/memory.usage_in_bytes"),
        ]
        for limit_path, usage_path in cgroup_pairs:
            try:
                if os.path.exists(limit_path) and os.path.exists(usage_path):
                    raw_limit = open(limit_path, "r", encoding="utf-8").read().strip()
                    if raw_limit == "max":
                        continue
                    limit_bytes = int(raw_limit)
                    if 0 < limit_bytes < host_mem.total:
                        used_bytes = int(open(usage_path, "r", encoding="utf-8").read().strip())
                        total_gb = limit_bytes / (1024 ** 3)
                        used_gb = used_bytes / (1024 ** 3)
                        decimals = 2 if total_gb < 1.0 else 1
                        return round(used_gb, decimals), round(total_gb, decimals)
            except Exception:
                continue
    return round(host_mem.used / (1024 ** 3), 1), round(host_mem.total / (1024 ** 3), 1)


@app.route('/api/status')
@require_auth
def api_status():
    # 1. Calculate System Uptime
    uptime_seconds = int(time.time() - START_TIME)
    days = uptime_seconds // 86400
    hours = (uptime_seconds % 86400) // 3600
    minutes = (uptime_seconds % 3600) // 60
    seconds = uptime_seconds % 60
    uptime_str = f"{days}d {hours:02d}:{minutes:02d}:{seconds:02d}"

    # Stream Active Check (handles camera index 0 properly)
    is_stream_active = is_valid_video_source(getattr(pipeline, 'video_source', None))

    if not is_stream_active:
        person_count = 0
        hvac_data = {
            "ac_active_count": 0,
            "ac_mode": "off",
            "ac_status_text": "ALL ACs OFF (SYSTEM STANDBY - NO ACTIVE STREAM)",
            "description": "STANDBY (No Active Video Stream)",
            "fan_speed": "off",
            "louver_position": "closed",
            "temp_min": 0,
            "temp_max": 0,
            "occupancy_level": "STANDBY",
            "uptime": uptime_str,
            "latency": None
        }
    else:
        # 2. Get count from pipeline
        try:
            _, person_count = pipeline.get_latest_results()
        except Exception:
            person_count = 0

        # 3. Get yaml rules from cooling_controller
        try:
            hvac_data = pipeline.cooling_controller.regulate_cooling_system(person_count)
        except Exception:
            hvac_data = {}

        # Latency
        current_latency = getattr(pipeline, 'latest_latency_ms', None)
        
        if isinstance(hvac_data, dict):
            hvac_data["uptime"] = uptime_str
            
            if isinstance(current_latency, (int, float)):
                hvac_data["latency"] = f"{current_latency:.1f} ms"
            else:
                hvac_data["latency"] = None

            if "temp_min" not in hvac_data: hvac_data["temp_min"] = None
            if "temp_max" not in hvac_data: hvac_data["temp_max"] = None
            if "ac_mode" not in hvac_data: hvac_data["ac_mode"] = None
            if "ac_status_text" not in hvac_data: hvac_data["ac_status_text"] = None
        else:
            hvac_data = {
                "uptime": uptime_str,
                "latency": None,
                "temp_min": None,
                "temp_max": None,
                "ac_mode": None,
                "ac_status_text": None
            }

    # Dynamic max capacity from active AC rules (defaults to 150)
    current_rules = pipeline.cooling_controller.get_rules() if hasattr(pipeline, 'cooling_controller') else {}
    capacity = max((int(r.get("max_students", 0)) for r in current_rules.values()), default=150) or 150
    percentage = min(100.0, round((person_count / capacity) * 100, 1)) if capacity > 0 else 0

    # 4 AC System cards (Default fallback is 0 active ACs / OFF when no students or unitialized)
    active_count = hvac_data.get("ac_active_count", 0) if (isinstance(hvac_data, dict) and "ac_active_count" in hvac_data) else 0
    fan_spd = hvac_data.get("fan_speed", "off").upper() if (isinstance(hvac_data, dict) and "fan_speed" in hvac_data) else "OFF"
    louver = hvac_data.get("louver_position", "closed").upper() if (isinstance(hvac_data, dict) and "louver_position" in hvac_data) else "CLOSED"
    
    ac_units = []
    for i in range(1, 5):
        is_active = i <= active_count
        ac_units.append({
            "id": i,
            "status": "ACTIVE" if is_active else "STANDBY",
            "fan_speed": fan_spd if is_active else "OFF",
            "louver": louver if is_active else "CLOSED"
        })

    # Hardware Telemetry (CPU & GPU)
    memory_used_gb, memory_total_gb = _get_memory_stats_gb()
    cpu_usage_percent = f"{psutil.cpu_percent(interval=None)}%"

    try:
        cpu_freq = psutil.cpu_freq()
        frequency_str = f"{round(cpu_freq.current)} MHz" if cpu_freq else "Not Measured"
    except Exception:
        frequency_str = "Not Measured"

    # Cache GPU stats for 5 seconds to avoid spawning nvidia-smi subprocess on every poll
    now_ts = time.time()
    if not hasattr(api_status, "_gpu_cache") or (now_ts - api_status._gpu_cache_ts) > 5.0:
        gpu_name, gpu_usage_str, gpu_mem_str, gpu_temp_str = "N/A", "0.0 %", "0 / 0 GB", "N/A"
        try:
            gpus = GPUtil.getGPUs()
            if gpus:
                gpu = gpus[0]
                gpu_name = gpu.name
                gpu_usage_str = f"{round(gpu.load * 100, 1)} %"
                gpu_mem_str = f"{round(gpu.memoryUsed / 1024, 1)} / {round(gpu.memoryTotal / 1024, 1)} GB"
                gpu_temp_str = f"{gpu.temperature} °C"
        except Exception as e:
            logger.warning(f"GPU Fetch Error: {e}")
        api_status._gpu_cache = (gpu_name, gpu_usage_str, gpu_mem_str, gpu_temp_str)
        api_status._gpu_cache_ts = now_ts
    else:
        gpu_name, gpu_usage_str, gpu_mem_str, gpu_temp_str = api_status._gpu_cache

    # Real Dynamic Host IP & ONNX Model Metadata
    try:
        hostname = socket.gethostname()
        host_ip = socket.gethostbyname(hostname)
    except Exception:
        host_ip = "127.0.0.1"

    model_path = str(getattr(model_predictor, 'onnx_path', os.path.join("models", "yolo11n.onnx")))
    if os.path.exists(model_path):
        model_size_mb = round(os.path.getsize(model_path) / (1024 * 1024), 1)
    else:
        model_size_mb = 0.0

    exec_provider = "Disabled (Model Missing)"
    try:
        if model_predictor.session is not None:
            active_providers = model_predictor.session.get_providers()
            if active_providers:
                exec_provider = f"{active_providers[0]} (ONNX Runtime)"
    except Exception:
        pass

    # Stream Active Status Text
    stream_status_text = "STREAM SOURCE ACTIVE" if is_stream_active else "STANDBY (NO VIDEO SOURCE)"

    status_data = {
        "is_stream_active": is_stream_active,
        "stream_status_text": stream_status_text,
        "person_count": person_count,
        "capacity": capacity,
        "occupancy_percentage": percentage,
        "occupancy_level": hvac_data.get("occupancy_level", "LOW").upper() if isinstance(hvac_data, dict) else "LOW",
        "system_metrics": {
            "uptime": uptime_str,
            "latency": hvac_data.get("latency") if isinstance(hvac_data, dict) else None
        },
        "onnx_info": {
            "execution_provider": exec_provider,
            "model_name": f"YOLOv11n.onnx ({model_size_mb} MB)",
            "model_file": os.path.basename(model_path),
            "model_size_mb": model_size_mb,
            "ip_address": host_ip
        },
        "node_info": {
            "hostname": hostname if 'hostname' in locals() else "NODE-01",
            "os_info": f"{platform.system()} {platform.release()} ({platform.machine()})",
            "memory_used_gb": memory_used_gb,
            "memory_total_gb": memory_total_gb
        },
        "cloud_sync": {
            "connected": collection is not None,
            "db_name": DB_NAME or "Not configured",
            "collection_name": COLLECTION_NAME or "Not configured"
        },
        "hvac": hvac_data,
        "ac_units": ac_units,
        "Machine_Performance": {
            "cpu_frequency": frequency_str,
            "cpu_usage": cpu_usage_percent,
            "cpu_memory": f"{memory_used_gb} / {memory_total_gb} GB",
            "gpu_name": gpu_name,
            "gpu_usage": gpu_usage_str,
            "gpu_memory": gpu_mem_str,
            "gpu_temp": gpu_temp_str
        }
    }
    return jsonify(status_data)

@app.route('/api/analytics_logs', methods=['GET'])
@require_auth
def analytics_logs():
    """
    Get real data from mongodb and display
    """
    if collection is None:
        return jsonify({
            "capture_logs": [],
            "db_logs": [{"timestamp": "N/A", "level": "WARNING", "message": "Database is offline or not configured."}]
        })

    try:
        # Fetch data from MongoDB  (Descending order, 15 records)
        cursor = collection.find().sort("_id", -1).limit(15)
        
        capture_logs = []
        db_logs = []

        for doc in cursor:
            hvac_info = doc.get("hvac_control", {})
            doc_id_str = str(doc.get("_id", "N/A"))
            short_id = doc_id_str[-8:] if len(doc_id_str) >= 8 else doc_id_str
            
            t_min = hvac_info.get("target_temp_min", 25.0)
            t_max = hvac_info.get("target_temp_max", 26.0)
            temp_range_str = f"{t_min} - {t_max}°C" if t_min and t_max else "25.0 - 26.0°C"

            capture_logs.append({
                "doc_id": doc_id_str,
                "short_id": short_id,
                "time": doc.get("timestamp", "N/A"),
                "persons": doc.get("student_count", 0),
                "occupancy": (doc.get("occupancy_level", "empty")).upper(),
                "ac_mode": (hvac_info.get("ac_mode", "baseline")).upper(),
                "ac_count": hvac_info.get("ac_active_count", 1),
                "fan_speed": (hvac_info.get("fan_speed", "low")).upper(),
                "louver": (hvac_info.get("louver_position", "down")).upper(),
                "temp_range": temp_range_str,
                "image_base64": doc.get("image_base64", ""),
                "image_path": doc.get("image_path", "")
            })

            db_logs.append({
                "doc_id": short_id,
                "timestamp": doc.get("timestamp", "N/A"),
                "level": "SUCCESS",
                "action": "MONGO_INSERT_OK",
                "message": f"Doc #{short_id} logged | Students: {doc.get('student_count', 0)} | ACs Active: {hvac_info.get('ac_active_count', 1)}/4 ({hvac_info.get('ac_mode', 'baseline').upper()}) | Temp: {temp_range_str}"
            })

        return jsonify({
            "status": "connected",
            "total_fetched": len(capture_logs),
            "capture_logs": capture_logs,
            "db_logs": db_logs
        })

    except Exception as e:
        return jsonify({
            "status": "error",
            "error": str(e),
            "capture_logs": [],
            "db_logs": [{"timestamp": "N/A", "level": "ERROR", "action": "DB_CONNECTION_FAIL", "message": f"DB Fetch Error: {str(e)}"}]
        }), 500


@app.route('/api/export_captures', methods=['GET'])
@require_auth
def export_captures():
    """Exports MongoDB captured frames (decoded JPGs) and telemetry CSV as a single ZIP archive."""
    if collection is None:
        return jsonify({"error": "Database is offline or not configured."}), 503

    try:
        cursor = collection.find().sort("_id", -1).limit(200)
        zip_buffer = io.BytesIO()
        csv_buffer = io.StringIO()
        writer = csv.writer(csv_buffer)
        writer.writerow([
            "doc_id", "timestamp", "student_count", "occupancy_level",
            "ac_active_count", "ac_mode", "temp_min", "temp_max",
            "fan_speed", "louver_position", "image_filename"
        ])

        with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            for idx, doc in enumerate(cursor, start=1):
                hvac = doc.get("hvac_control", {})
                ts = str(doc.get("timestamp", "N/A"))
                safe_ts = ts.replace(":", "-").replace(" ", "_")
                students = doc.get("student_count", 0)
                img_filename = ""

                b64_img = doc.get("image_base64", "")
                if b64_img:
                    try:
                        img_bytes = base64.b64decode(b64_img)
                        img_filename = f"images/capture_{idx:03d}_{safe_ts}_count_{students}.jpg"
                        zf.writestr(img_filename, img_bytes)
                    except Exception:
                        img_filename = ""

                writer.writerow([
                    str(doc.get("_id", "")),
                    ts,
                    students,
                    doc.get("occupancy_level", ""),
                    hvac.get("ac_active_count", ""),
                    hvac.get("ac_mode", ""),
                    hvac.get("target_temp_min", ""),
                    hvac.get("target_temp_max", ""),
                    hvac.get("fan_speed", ""),
                    hvac.get("louver_position", ""),
                    img_filename
                ])

            zf.writestr("captures_telemetry.csv", csv_buffer.getvalue())

        zip_buffer.seek(0)
        return send_file(
            zip_buffer,
            mimetype="application/zip",
            as_attachment=True,
            download_name=f"smart_cooling_captures_{time.strftime('%Y%m%d_%H%M%S')}.zip"
        )
    except Exception as e:
        logger.error(f"Error exporting captures: {e}", exc_info=True)
        return jsonify({"error": str(e)}), 500


@app.route('/api/delete_capture/<doc_id>', methods=['DELETE'])
@require_admin
def delete_capture(doc_id):
    """Deletes a specific captured frame record from MongoDB Atlas by ObjectId."""
    if collection is None:
        return jsonify({"success": False, "error": "Database is offline or not configured."}), 503

    try:
        from bson.objectid import ObjectId
        result = collection.delete_one({"_id": ObjectId(doc_id)})
        if result.deleted_count == 1:
            logger.info(f"Deleted captured record #{doc_id[-8:]} from MongoDB Atlas.")
            log_system_event("INFO", "FlaskServer", "delete_capture", 574, f"Deleted capture record #{doc_id[-8:]}", time.strftime("%Y-%m-%d %H:%M:%S"))
            return jsonify({"success": True, "message": "Capture record deleted."})
        return jsonify({"success": False, "error": "Record not found."}), 404
    except Exception as e:
        logger.error(f"Error deleting capture {doc_id}: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/export_system_logs', methods=['GET'])
@require_auth
def export_system_logs():
    """Exports system execution logs from MongoDB (or local fallback) as a downloadable CSV."""
    level_filter = request.args.get("level", "ALL").upper()
    try:
        csv_buffer = io.StringIO()
        writer = csv.writer(csv_buffer)
        writer.writerow(["timestamp", "level", "module", "function", "line", "message"])

        if system_log_collection is not None:
            if level_filter == "ALL":
                query = {}
            elif level_filter == "ERROR":
                query = {"level": {"$in": ["ERROR", "CRITICAL"]}}
            else:
                query = {"level": level_filter}
            for doc in system_log_collection.find(query).sort("_id", -1).limit(500):
                writer.writerow([
                    doc.get("timestamp", ""),
                    doc.get("level", ""),
                    doc.get("module", ""),
                    doc.get("function", ""),
                    doc.get("line", ""),
                    doc.get("message", "")
                ])
        else:
            main_log = os.path.join("logs", "system_execution.log")
            if os.path.exists(main_log):
                with open(main_log, "r", encoding="utf-8", errors="ignore") as f:
                    for line in f:
                        line = line.strip()
                        if not line:
                            continue
                        lvl = "ERROR" if ("ERROR" in line[:35] or "CRITICAL" in line[:35]) else ("WARNING" if "WARNING" in line[:35] else "INFO")
                        if level_filter != "ALL" and lvl != level_filter:
                            continue
                        writer.writerow([line[:19], lvl, "LocalLog", "", "", line])

        out = io.BytesIO(csv_buffer.getvalue().encode("utf-8"))
        out.seek(0)
        return send_file(
            out,
            mimetype="text/csv",
            as_attachment=True,
            download_name=f"smart_cooling_system_logs_{level_filter.lower()}_{time.strftime('%Y%m%d_%H%M%S')}.csv"
        )
    except Exception as e:
        logger.error(f"Error exporting system logs: {e}", exc_info=True)
        return jsonify({"error": str(e)}), 500

@app.route('/api/system_logs', methods=['GET'])
@require_auth
def api_system_logs():
    """Fetches system execution and error logs from MongoDB system_logs collection (with local log fallback)."""
    level_filter = request.args.get("level", "ALL").upper()
    try:
        if system_log_collection is not None:
            if level_filter == "ALL":
                query = {}
            elif level_filter == "ERROR":
                query = {"level": {"$in": ["ERROR", "CRITICAL"]}}
            else:
                query = {"level": level_filter}
            cursor = system_log_collection.find(query).sort("_id", -1).limit(50)
            db_system_logs = []
            for doc in cursor:
                db_system_logs.append({
                    "timestamp": doc.get("timestamp", "N/A"),
                    "level": doc.get("level", "INFO"),
                    "module": doc.get("module", "System"),
                    "function": doc.get("function", ""),
                    "line": doc.get("line", 0),
                    "message": doc.get("message", "")
                })
            # Return chronological order for terminal-like display
            db_system_logs.reverse()
            return jsonify({"source": "mongodb", "logs": db_system_logs})

        # Fallback to local log file if MongoDB is offline (with level filtering)
        main_log = os.path.join("logs", "system_execution.log")
        fallback_logs = []
        if os.path.exists(main_log):
            with open(main_log, "r", encoding="utf-8", errors="ignore") as f:
                lines = [line.strip() for line in f.readlines() if line.strip()]
            for line in lines:
                if "| ERROR" in line or "| CRITICAL" in line or "ERROR" in line[:35] or "CRITICAL" in line[:35]:
                    lvl = "ERROR"
                elif "| WARNING" in line or "WARNING" in line[:35]:
                    lvl = "WARNING"
                else:
                    lvl = "INFO"

                if level_filter != "ALL" and lvl != level_filter:
                    continue

                fallback_logs.append({
                    "timestamp": line[:19] if len(line) >= 19 else "N/A",
                    "level": lvl,
                    "module": "LocalLog",
                    "function": "",
                    "line": 0,
                    "message": line
                })
            fallback_logs = fallback_logs[-50:]
        return jsonify({"source": "local_file", "logs": fallback_logs})
    except Exception as e:
        logger.error(f"Error fetching system logs: {e}", exc_info=True)
        return jsonify({"error": str(e), "logs": []}), 500
    

@app.route('/api/get_model_config', methods=['GET'])
@require_auth
def get_model_config():
    try:
        conf = getattr(model_predictor, 'CONFIDENCE_THRESHOLD', 0.10)
        nms = getattr(model_predictor, 'NMS_THRESHOLD', 0.75)
        return jsonify({
            "confidence_threshold": float(conf),
            "nms_threshold": float(nms)
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/update_model_config', methods=['POST'])
@require_admin
def update_model_config():
    try:
        data = request.json
        new_conf = float(data.get('confidence_threshold', 0.10))
        new_nms = float(data.get('nms_threshold', 0.75))

        # 1. Update in-memory thresholds inside model_predictor.py instantly
        model_predictor.update_thresholds(new_conf, new_nms)

        # 2. Update pipeline attributes if referenced there
        if hasattr(pipeline, 'conf_threshold'):
            pipeline.conf_threshold = new_conf
        if hasattr(pipeline, 'nms_threshold'):
            pipeline.nms_threshold = new_nms

        # 3. Update params.yaml file for persistence
        yaml_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'params.yaml')
        
        with open(yaml_path, 'r', encoding='utf-8') as file:
            config = yaml.safe_load(file)
            
        if 'MODEL_CONFIG' in config:
            config['MODEL_CONFIG']['confidence_threshold'] = new_conf
            config['MODEL_CONFIG']['nms_threshold'] = new_nms
            
            with open(yaml_path, 'w', encoding='utf-8') as file:
                yaml.dump(config, file, default_flow_style=False)

        return jsonify({
            "success": True, 
            "message": "Model configuration updated successfully",
            "new_config": {"conf": new_conf, "nms": new_nms}
        })
    except Exception as e:
        logger.error(f"Error updating config: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/get_ac_rules', methods=['GET'])
@require_auth
def get_ac_rules():
    try:
        rules = pipeline.cooling_controller.get_rules()
        tier_order = ["empty_occupancy", "low_occupancy", "medium_occupancy", "high_occupancy", "full_occupancy"]
        ordered_keys = [k for k in tier_order if k in rules] + [k for k in rules if k not in tier_order]
        ordered_rules = [{"key": k, **rules[k]} for k in ordered_keys]
        return jsonify({"success": True, "rules": ordered_rules})
    except Exception as e:
        return jsonify({"success": False, "error": str(e)}), 500


@app.route('/api/update_ac_rules', methods=['POST'])
@require_admin
def update_ac_rules():
    try:
        data = request.json or {}
        incoming_rules = data.get("rules", {})
        if not isinstance(incoming_rules, dict) or not incoming_rules:
            return jsonify({"success": False, "error": "Invalid or empty rules payload"}), 400

        existing_rules = pipeline.cooling_controller.get_rules()
        updated_rules = {}

        for key, vals in incoming_rules.items():
            base = existing_rules.get(key, {})
            min_s = int(vals.get("min_students", base.get("min_students", 0)))
            max_s = int(vals.get("max_students", base.get("max_students", 0)))
            ac_count = int(vals.get("ac_active_count", base.get("ac_active_count", 1)))
            t_min = float(vals.get("temp_min", base.get("temp_min", 24.0)))
            t_max = float(vals.get("temp_max", base.get("temp_max", 25.0)))
            ac_mode = str(vals.get("ac_mode", base.get("ac_mode", "baseline"))).strip().lower()
            fan_speed = str(vals.get("fan_speed", base.get("fan_speed", "low"))).strip().lower()
            louver = str(vals.get("louver_position", base.get("louver_position", "down"))).strip().lower()

            if min_s < 0 or max_s < min_s:
                return jsonify({"success": False, "error": f"Invalid student range in '{key}' ({min_s}-{max_s})"}), 400
            if not (0 <= ac_count <= 4):
                return jsonify({"success": False, "error": f"Active AC count must be 0-4 in '{key}'"}), 400
            if t_min < 16.0 or t_max > 30.0 or t_max < t_min:
                return jsonify({"success": False, "error": f"Invalid temperature range in '{key}' ({t_min}-{t_max}°C)"}), 400

            occ_level = str(vals.get("occupancy_level", base.get("occupancy_level", key.replace("_occupancy", "")))).strip().lower()
            desc = str(vals.get("description", base.get("description", occ_level.upper()))).strip()
            status_text = (
                f"ALL ACs OFF ({occ_level.upper()})"
                if ac_count == 0
                else f"AC {ac_count} ON ({ac_mode.capitalize()})"
            )

            updated_rules[key] = {
                "occupancy_level": occ_level,
                "min_students": min_s,
                "max_students": max_s,
                "ac_active_count": ac_count,
                "ac_mode": ac_mode,
                "ac_status_text": status_text,
                "temp_min": t_min,
                "temp_max": t_max,
                "fan_speed": fan_speed,
                "louver_position": louver,
                "description": desc,
            }

        # 1. Update in-memory rules immediately (zero downtime)
        pipeline.cooling_controller.update_rules(updated_rules)

        # 2. Persist to params.yaml
        yaml_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'params.yaml')
        with open(yaml_path, 'r', encoding='utf-8') as file:
            config = yaml.safe_load(file) or {}

        config['AC_CONTROL_RULES'] = updated_rules
        with open(yaml_path, 'w', encoding='utf-8') as file:
            yaml.dump(config, file, default_flow_style=False, sort_keys=False)

        return jsonify({
            "success": True,
            "message": "Occupancy control rules updated live and saved to params.yaml!"
        })
    except Exception as e:
        logger.error(f"Error updating AC rules: {e}", exc_info=True)
        return jsonify({"success": False, "error": str(e)}), 500

if __name__ == '__main__':
    # Disable Werkzeug reloader to prevent double-initializing PredictionPipeline & InferenceWorker
    app.run(host='0.0.0.0', port=int(os.getenv("PORT", 5000)), debug=False)



    #http://127.0.0.1:5000