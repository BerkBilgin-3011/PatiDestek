import Constants from "expo-constants";
import { Platform } from "react-native";
import { sessionStore } from "./sessionStore";

const API_PORT = 8000;
const OFFLINE = "Sunucuya ulaşılamadı. Bağlantını kontrol edip tekrar dene.";
/** Geliştirme bilgisayarının adresi otomatik bulunamazsa kullanılır. */
const FALLBACK_HOST = "172.20.10.4";

function resolveHost(): string {
  if (Platform.OS === "web") return "127.0.0.1";
  // Telefon uygulamayı hangi bilgisayardan yüklüyorsa backend de oradadır.
  const host = Constants.expoConfig?.hostUri?.split(":")[0];
  return host && host !== "localhost" && host !== "127.0.0.1" ? host : FALLBACK_HOST;
}

const SERVER_URL = `http://${resolveHost()}:${API_PORT}`;
export const API_URL = `${SERVER_URL}/api/v1`;

let accessToken = "";
let refreshToken = "";
/** İnternet kesikse oturum silinmez; yalnızca sunucu reddederse biter. */
type RefreshResult = "ok" | "rejected" | "offline";

let refreshing: Promise<RefreshResult> | null = null;
let onSessionExpired: (() => void) | null = null;

export function setSession(access: string, refresh = "") {
  accessToken = access;
  refreshToken = refresh;
  if (refresh) sessionStore.write(refresh);
  else sessionStore.clear();
}

/** Uygulama açılırken saklanan oturumu geri yükler. */
export async function restoreSession(): Promise<RefreshResult> {
  refreshToken = (await sessionStore.read()) ?? "";
  const result = await refreshSession();
  if (result === "rejected" && refreshToken) clearSession();
  return result;
}

export function clearSession() {
  setSession("", "");
}

export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

/** Herkese açık görsellerin (/media/...) tam adresi. */
export function mediaUrl(path?: string | null): string | undefined {
  return path ? `${SERVER_URL}${path}` : undefined;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  try {
    return await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new Error(OFFLINE);
  }
}

async function refreshSession(): Promise<RefreshResult> {
  if (!refreshToken) return "rejected";
  // Aynı anda düşen istekler tek bir yenileme isteğini paylaşır.
  refreshing ??= (async (): Promise<RefreshResult> => {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (response.status >= 500) return "offline";
    if (!response.ok) return "rejected";
    const data = await response.json();
    setSession(data.access_token, data.refresh_token);
    return "ok";
  })()
    .catch((): RefreshResult => "offline")
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function authorizedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const hadSession = Boolean(accessToken);
  let response = await send(path, init);
  if (response.status === 401 && hadSession) {
    const result = await refreshSession();
    if (result === "offline") throw new Error(OFFLINE);
    if (result === "ok") response = await send(path, init);
    if (response.status === 401) {
      clearSession();
      onSessionExpired?.();
      throw new Error("Oturumun sona erdi. Tekrar giriş yap.");
    }
  }
  return response;
}

async function readJson<T>(response: Response): Promise<T> {
  const text = await response.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Sunucudan geçersiz yanıt alındı.");
  }
  if (!response.ok) {
    if (typeof data.detail === "string") throw new Error(data.detail);
    if (response.status === 422) throw new Error("Girdiğin bilgileri kontrol edip tekrar dene.");
    throw new Error(data.message || `İstek başarısız: ${response.status}`);
  }
  return data as T;
}

export async function apiRequest<T = any>(endpoint: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await authorizedFetch(endpoint, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return readJson<T>(response);
}

export async function uploadPhotoRequest<T = any>(
  endpoint: string,
  uri: string,
  filename: string,
  mimeType: string,
  note?: string,
): Promise<T> {
  const formData = new FormData();
  if (Platform.OS === "web") {
    const blob = await (await fetch(uri)).blob();
    formData.append("file", blob, filename);
  } else {
    formData.append("file", { uri, name: filename, type: mimeType } as any);
  }
  const query = note?.trim() ? `?note=${encodeURIComponent(note.trim())}` : "";
  const response = await authorizedFetch(`${endpoint}${query}`, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });
  return readJson<T>(response);
}

/** Oturum gerektiren görseli hem web'de hem telefonda gösterilebilecek biçimde getirir. */
export async function fetchAuthenticatedImage(endpoint: string): Promise<string> {
  const response = await authorizedFetch(endpoint);
  if (!response.ok) throw new Error("Fotoğraf yüklenemedi.");
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Fotoğraf yüklenemedi."));
    reader.readAsDataURL(blob);
  });
}
