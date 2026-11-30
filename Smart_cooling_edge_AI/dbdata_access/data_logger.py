import os
from concurrent.futures import ThreadPoolExecutor
from pymongo import MongoClient
import certifi
from dotenv import load_dotenv
from Smart_cooling_edge_AI.logging.logger import get_logger, register_db_log_sink

logger = get_logger("DatabaseLogger")

load_dotenv()
DB_NAME = os.getenv("DB_NAME")
COLLECTION_NAME = os.getenv("COLLECTION_NAME")
LOG_COLLECTION_NAME = os.getenv("LOG_COLLECTION_NAME", "system_logs")
CONNECTION_URI = os.getenv("MONGODB_URI")

client = None
data_base = None
collection = None
system_log_collection = None

# Non-blocking background executor for async DB writes
_db_executor = ThreadPoolExecutor(max_workers=2)

if not CONNECTION_URI:
    logger.warning("MONGODB_URI is missing from .env. Database logging will be disabled.")
elif not DB_NAME or not COLLECTION_NAME:
    logger.warning("DB_NAME or COLLECTION_NAME is missing from .env. Database logging will be disabled.")
else:
    try:
        logger.info("Attempting to connect to MongoDB Atlas...")
        client = MongoClient(CONNECTION_URI, tlsCAFile=certifi.where(), serverSelectionTimeoutMS=5000)
        client.admin.command("ping")
        logger.info("Successfully connected to MongoDB Atlas!")

        data_base = client[DB_NAME]
        collection = data_base[COLLECTION_NAME]
        system_log_collection = data_base[LOG_COLLECTION_NAME]
    except Exception as e:
        logger.critical(f"MongoDB Connection Error: {str(e)}", exc_info=True)
        client = None
        data_base = None
        collection = None
        system_log_collection = None


def _insert_system_log(log_doc: dict) -> None:
    if system_log_collection is None:
        return
    try:
        system_log_collection.insert_one(log_doc)
    except Exception as e:
        logger.error(f"Failed to insert system log into MongoDB: {str(e)}")


def log_system_event(level: str, module: str, func_name: str, line_no: int, message: str, timestamp_str: str) -> None:
    """Asynchronously logs system execution events and errors to MongoDB system_logs collection."""
    if system_log_collection is None:
        return
    doc = {
        "timestamp": timestamp_str,
        "level": level.upper(),
        "module": module,
        "function": func_name,
        "line": line_no,
        "message": message,
    }
    _db_executor.submit(_insert_system_log, doc)


if system_log_collection is not None:
    register_db_log_sink(log_system_event)


def log_frame_capture(person_count: int, hvac_data: dict, image_base64: str, timestamp_str: str) -> bool:
    """
    Stores a manually captured classroom snapshot (compressed JPEG Base64)
    along with occupancy count and HVAC state in MongoDB Atlas.
    """
    if collection is None:
        logger.warning("Database collection is offline. Skipping frame capture upload.")
        return False

    log_document = {
        "timestamp": timestamp_str,
        "student_count": person_count,
        "occupancy_level": hvac_data.get("occupancy_level", "unknown"),
        "hvac_control": {
            "ac_active_count": hvac_data.get("ac_active_count", 0),
            "ac_mode": hvac_data.get("ac_mode", "off"),
            "target_temp_min": hvac_data.get("temp_min", 0.0),
            "target_temp_max": hvac_data.get("temp_max", 0.0),
            "fan_speed": hvac_data.get("fan_speed", "off"),
            "louver_position": hvac_data.get("louver_position", "closed"),
        },
        "image_base64": image_base64,
    }

    try:
        collection.insert_one(log_document)
        logger.info(f"Captured frame & telemetry stored in MongoDB Atlas (Students: {person_count}).")
        return True
    except Exception as e:
        logger.error(f"Failed to insert frame capture into MongoDB: {str(e)}", exc_info=True)
        return False
