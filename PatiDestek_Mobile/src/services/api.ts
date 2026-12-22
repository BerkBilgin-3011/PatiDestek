import { Platform } from "react-native";

const API_URL =
  Platform.OS === "web"
    ? "http://127.0.0.1:8000/api/v1"
    : "http://172.20.10.4:8000/api/v1";

let accessToken = "";

export function setAccessToken(token: string) {
  accessToken = token;
}

export async function apiRequest<T = any>(
  endpoint: string,
  method: string = "GET",
  body?: any,
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

  const text = await response.text();
  let data: any = {};

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Sunucudan geçersiz yanıt alındı.");
  }

  if (!response.ok) {
    throw new Error(
      data.detail || data.message || `İstek başarısız: ${response.status}`,
    );
  }

  return data as T;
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
    const fileResponse = await fetch(uri);
    const fileBlob = await fileResponse.blob();
    formData.append("file", fileBlob, filename);
  } else {
    formData.append(
      "file",
      {
        uri,
        name: filename,
        type: mimeType,
      } as any,
    );
  }

  const query = note
    ? `?note=${encodeURIComponent(note)}`
    : "";

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_URL}${endpoint}${query}`, {
    method: "POST",
    headers,
    body: formData,
  });

  const text = await response.text();
  let data: any = {};

  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error("Sunucudan geçersiz yanıt alındı.");
  }

  if (!response.ok) {
    throw new Error(
      data.detail || data.message || `Fotoğraf yüklenemedi: ${response.status}`,
    );
  }

  return data as T;
}

export { API_URL };

export async function fetchAuthenticatedImage(endpoint: string): Promise<string> {
  const headers: Record<string, string> = {};

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(`${API_URL}${endpoint}`, { headers });

  if (!response.ok) {
    throw new Error(`Fotoğraf yüklenemedi: ${response.status}`);
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

