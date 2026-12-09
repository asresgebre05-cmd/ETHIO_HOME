import type { Location, NotificationItem, Page, Profile, Property, Session } from "./types";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

function accessToken(): string | null {
  return sessionStorage.getItem("ethio-home-access");
}

async function refreshSession(): Promise<boolean> {
  const refresh = sessionStorage.getItem("ethio-home-refresh");
  if (!refresh) return false;
  const response = await fetch(`${API_URL}/auth/token/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
  });
  if (!response.ok) {
    clearSession();
    return false;
  }
  const tokens = await response.json() as { access: string; refresh?: string };
  sessionStorage.setItem("ethio-home-access", tokens.access);
  if (tokens.refresh) sessionStorage.setItem("ethio-home-refresh", tokens.refresh);
  return true;
}

export function saveSession(session: Session): void {
  sessionStorage.setItem("ethio-home-access", session.access);
  sessionStorage.setItem("ethio-home-refresh", session.refresh);
}

export function clearSession(): void {
  sessionStorage.removeItem("ethio-home-access");
  sessionStorage.removeItem("ethio-home-refresh");
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  if (accessToken()) headers.set("Authorization", `Bearer ${accessToken()}`);
  let response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (response.status === 401 && await refreshSession()) {
    headers.set("Authorization", `Bearer ${accessToken()}`);
    response = await fetch(`${API_URL}${path}`, { ...init, headers });
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { detail?: string } | null;
    throw new Error(body?.detail || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function download(path: string, filename: string): Promise<void> {
  const token = accessToken();
  const response = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function list<T>(path: string): Promise<T[]> {
  const result = await api<Page<T> | T[]>(path);
  return Array.isArray(result) ? result : result.results;
}

export const apiClient = {
  properties: (query = "") => list<Property>(`/properties/${query}`),
  property: (id: string) => api<Property>(`/properties/${id}/`),
  locations: () => list<Location>("/locations/"),
  profile: () => api<Profile>("/profile/"),
  notifications: () => list<NotificationItem>("/notifications/"),
};
