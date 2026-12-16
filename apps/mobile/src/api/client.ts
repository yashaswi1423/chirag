/**
 * AyuVerify API client.
 * On web (browser on PC): uses localhost:3001
 * On web (browser on phone): uses the PC's LAN IP
 * On Android device/emulator: uses app.json extra.apiBaseUrl
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

// Detect if running in a browser on a remote device (phone)
// When served by our single-port server (server.js), ALL requests go to the
// same origin (same host, same port) — the server proxies /api/* to the
// backend on localhost:3001. This works even on networks that block
// cross-port or cross-device traffic (institutional Wi-Fi).
function getApiBaseUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = window.location.hostname;
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (isLocal) {
      return 'http://localhost:3001'; // PC browser — direct to API
    } else {
      return ''; // Phone browser — same-origin proxy (server.js on :8081)
    }
  }
  // Native Android/iOS
  return (Constants.expoConfig?.extra?.['apiBaseUrl'] as string | undefined) ?? 'http://192.168.1.111:3001';
}

const BASE_URL: string = getApiBaseUrl();

export interface ApiResult<T> {
  ok: true;
  data: T;
}
export interface ApiError {
  ok: false;
  error: string;
  status: number;
}
export type ApiResponse<T> = ApiResult<T> | ApiError;

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> ?? {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  try {
    const res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    const body = await res.json() as T & { ok?: boolean; error?: string };
    if (!res.ok) {
      return { ok: false, error: (body as { error?: string }).error ?? 'Unknown error', status: res.status };
    }
    return { ok: true, data: body };
  } catch (err) {
    return { ok: false, error: String(err), status: 0 };
  }
}

export interface LoginResponse {
  ok: true;
  token: string;
  role: string;
  userId: string;
  publicKeyId: string;
}

export async function register(params: {
  username: string;
  password: string;
  role: string;
  publicKey: string;
  displayName?: string;
}): Promise<ApiResponse<{ userId: string; publicKeyId: string }>> {
  return request('/api/v1/auth/register', { method: 'POST', body: JSON.stringify(params) });
}

export async function login(
  username: string,
  password: string,
  devicePublicKey?: string,
): Promise<ApiResponse<LoginResponse>> {
  return request('/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, ...(devicePublicKey ? { devicePublicKey } : {}) }),
  });
}

export async function ingest(envelope: unknown, token: string): Promise<ApiResponse<unknown>> {
  return request('/api/v1/ingest', { method: 'POST', body: JSON.stringify(envelope) }, token);
}

export interface PhotoVerdict {
  image_sha256: string;
  status:       'PLANT' | 'NOT_PLANT' | 'UNCLEAR';
  plant_score:  number;
  label:        string;
  duplicate:    boolean;
}

export async function verifyPhoto(photo: Blob, token: string, batchId: string): Promise<ApiResponse<PhotoVerdict>> {
  return request(`/api/v1/images/verify?batchId=${encodeURIComponent(batchId)}`, {
    method: 'POST',
    headers: { 'Content-Type': photo.type || 'image/jpeg' },
    body: photo,
  }, token);
}

export async function getBatch(batchId: string, token: string): Promise<ApiResponse<unknown>> {
  return request(`/api/v1/batches/${batchId}`, {}, token);
}

export async function getBatchBundle(batchId: string, token: string): Promise<ApiResponse<unknown>> {
  return request(`/api/v1/batches/${batchId}/bundle`, {}, token);
}

export async function sendSmsSegments(segments: string[]): Promise<ApiResponse<unknown>> {
  return request('/api/v1/sms/inbound', { method: 'POST', body: JSON.stringify({ segments }) });
}

/**
 * Raw fetch (same-origin aware) — used by ensureKeyRegistered.
 */
export function rawFetch(base: string): (path: string, opts: RequestInit) => Promise<Response> {
  return (path: string, opts: RequestInit) =>
    fetch(`${base}${path}`, opts) as unknown as Promise<Response>;
}

export { BASE_URL };
