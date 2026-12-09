export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:5000";

const TOKEN_STORAGE_KEY = "tev_auth_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = getStoredToken();
  const headers = new Headers(init.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
  if (res.status === 401 && typeof window !== "undefined") {
    setStoredToken(null);
    if (!window.location.pathname.startsWith("/login")) {
      window.location.href = "/login";
    }
  }
  return res;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "operator" | string;
}

export interface ManagedUser extends AuthUser {
  created_at: string;
}

export interface AcUnitStatus {
  id: number;
  status: "ACTIVE" | "STANDBY";
  fan_speed: string;
  louver: string;
}

export interface HvacState {
  ac_active_count: number;
  ac_mode: string | null;
  ac_status_text: string | null;
  description?: string;
  fan_speed?: string;
  louver_position?: string;
  temp_min: number | null;
  temp_max: number | null;
  occupancy_level?: string;
  uptime?: string;
  latency?: string | null;
}

export interface SystemStatusResponse {
  is_stream_active: boolean;
  stream_status_text: string;
  person_count: number;
  capacity: number;
  occupancy_percentage: number;
  occupancy_level: string;
  system_metrics: {
    uptime: string;
    latency: string | null;
  };
  onnx_info: {
    execution_provider: string;
    model_name: string;
    model_file?: string;
    model_size_mb?: number;
    ip_address: string;
  };
  node_info?: {
    hostname: string;
    os_info: string;
    memory_used_gb: number;
    memory_total_gb: number;
  };
  cloud_sync?: {
    connected: boolean;
    db_name: string;
    collection_name: string;
  };
  hvac: HvacState;
  ac_units: AcUnitStatus[];
  Machine_Performance: {
    cpu_frequency: string;
    cpu_usage: string;
    cpu_memory: string;
    gpu_name: string;
    gpu_usage: string;
    gpu_memory: string;
    gpu_temp: string;
  };
}

export interface ActionResponse {
  success: boolean;
  message?: string;
  error?: string;
  student_count?: number;
  timestamp?: string;
}

export async function loginUser(
  email: string,
  password: string,
  remember_me = false
): Promise<{ success: boolean; token?: string; user?: AuthUser; error?: string }> {
  const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password, remember_me }),
  });
  const data = await res.json();
  if (data.success && data.token) {
    setStoredToken(data.token);
  }
  return data;
}

export async function logoutUser(): Promise<void> {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } finally {
    setStoredToken(null);
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const token = getStoredToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) {
      setStoredToken(null);
      return null;
    }
    const data = await res.json();
    return data.authenticated ? data.user : null;
  } catch {
    return null;
  }
}

export async function fetchUsers(): Promise<{
  success: boolean;
  users?: ManagedUser[];
  db_connected?: boolean;
  error?: string;
}> {
  const res = await apiFetch("/api/users", { cache: "no-store" });
  return res.json();
}

export async function createUserAccount(payload: {
  name: string;
  email: string;
  password: string;
  role: "admin" | "operator";
}): Promise<{ success: boolean; message?: string; user?: ManagedUser; error?: string }> {
  const res = await apiFetch("/api/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function updateUserAccount(
  userId: string,
  payload: {
    name: string;
    email: string;
    role: "admin" | "operator";
    password?: string;
  }
): Promise<{ success: boolean; message?: string; user?: ManagedUser; error?: string }> {
  const res = await apiFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function deleteUserAccount(userId: string): Promise<ActionResponse> {
  const res = await apiFetch(`/api/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });
  return res.json();
}

export function getVideoFeedUrl(cacheBuster?: number | string): string {
  const token = getStoredToken();
  const params = new URLSearchParams();
  if (token) params.set("token", token);
  if (cacheBuster !== undefined) params.set("t", String(cacheBuster));
  const query = params.toString();
  return query ? `${API_BASE_URL}/video_feed?${query}` : `${API_BASE_URL}/video_feed`;
}

export async function fetchSystemStatus(): Promise<SystemStatusResponse> {
  const res = await apiFetch("/api/status", { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Status request failed: ${res.status}`);
  }
  return res.json();
}

export async function uploadVideoStream(file: File): Promise<ActionResponse> {
  const formData = new FormData();
  formData.append("video", file);
  const res = await apiFetch("/api/upload_video", {
    method: "POST",
    body: formData,
  });
  return res.json();
}

export async function setVideoStreamUrl(url: string): Promise<ActionResponse> {
  const res = await apiFetch("/api/set_video_url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url }),
  });
  return res.json();
}

export async function stopVideoStream(): Promise<ActionResponse> {
  const res = await apiFetch("/api/stop_stream", {
    method: "POST",
  });
  return res.json();
}

export async function captureFrameSnapshot(): Promise<ActionResponse> {
  const res = await apiFetch("/api/capture_frame", {
    method: "POST",
  });
  return res.json();
}

export interface CaptureLogItem {
  doc_id: string;
  short_id: string;
  time: string;
  persons: number;
  occupancy: string;
  ac_mode: string;
  ac_count: number;
  fan_speed: string;
  louver: string;
  temp_range: string;
  image_base64: string;
  image_path: string;
}

export interface DbAuditItem {
  doc_id: string;
  timestamp: string;
  level: string;
  action: string;
  message: string;
}

export interface AnalyticsLogsResponse {
  status: string;
  total_fetched?: number;
  capture_logs: CaptureLogItem[];
  db_logs: DbAuditItem[];
}

export interface SystemLogEntry {
  timestamp: string;
  level: string;
  module: string;
  function: string;
  line: number;
  message: string;
}

export interface SystemLogsResponse {
  source: "mongodb" | "local_file" | string;
  logs: SystemLogEntry[];
}

export type LogLevelFilter = "ALL" | "ERROR" | "WARNING" | "INFO";

export async function fetchAnalyticsLogs(): Promise<AnalyticsLogsResponse> {
  const res = await apiFetch("/api/analytics_logs", {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Analytics request failed: ${res.status}`);
  }
  return res.json();
}

export async function fetchSystemLogs(
  level: LogLevelFilter = "ALL"
): Promise<SystemLogsResponse> {
  const res = await apiFetch(
    `/api/system_logs?level=${encodeURIComponent(level)}`,
    { cache: "no-store" }
  );
  if (!res.ok) {
    throw new Error(`System logs request failed: ${res.status}`);
  }
  return res.json();
}

export async function deleteCaptureRecord(
  docId: string
): Promise<ActionResponse> {
  const res = await apiFetch(`/api/delete_capture/${encodeURIComponent(docId)}`, {
    method: "DELETE",
  });
  return res.json();
}

export function getExportCapturesUrl(): string {
  const token = getStoredToken();
  return token
    ? `${API_BASE_URL}/api/export_captures?token=${encodeURIComponent(token)}`
    : `${API_BASE_URL}/api/export_captures`;
}

export function getExportSystemLogsUrl(level: LogLevelFilter = "ALL"): string {
  const token = getStoredToken();
  const base = `${API_BASE_URL}/api/export_system_logs?level=${encodeURIComponent(level)}`;
  return token ? `${base}&token=${encodeURIComponent(token)}` : base;
}

export interface ModelConfigResponse {
  confidence_threshold: number;
  nms_threshold: number;
}

export interface AcRuleItem {
  key: string;
  occupancy_level: string;
  min_students: number;
  max_students: number;
  ac_active_count: number;
  ac_mode: string;
  ac_status_text?: string;
  temp_min: number;
  temp_max: number;
  fan_speed: string;
  louver_position: string;
  description?: string;
}

export interface AcRulesResponse {
  success: boolean;
  rules: AcRuleItem[];
  error?: string;
}

export async function fetchModelConfig(): Promise<ModelConfigResponse> {
  const res = await apiFetch("/api/get_model_config", {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Model config fetch failed: ${res.status}`);
  }
  return res.json();
}

export async function updateModelConfig(
  confidence_threshold: number,
  nms_threshold: number
): Promise<ActionResponse> {
  const res = await apiFetch("/api/update_model_config", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confidence_threshold, nms_threshold }),
  });
  return res.json();
}

export async function fetchAcRules(): Promise<AcRulesResponse> {
  const res = await apiFetch("/api/get_ac_rules", {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`AC rules fetch failed: ${res.status}`);
  }
  return res.json();
}

export async function updateAcRules(
  rules: Record<string, Omit<AcRuleItem, "key" | "occupancy_level">>
): Promise<ActionResponse> {
  const res = await apiFetch("/api/update_ac_rules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rules }),
  });
  return res.json();
}
