const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api";

/** Use local mock data until the Django API is running. Set NEXT_PUBLIC_USE_MOCKS=false to hit the API. */
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS !== "false";

export class ApiError extends Error {
  constructor(
    public status: number,
    public data: unknown,
  ) {
    super(`API error ${status}`);
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : null;
}

/** Django's CSRF token. Fetches /auth/csrf/ once to get the cookie if we don't have it yet. */
async function csrfToken(): Promise<string | null> {
  const existing = readCookie("csrftoken");
  if (existing) return existing;
  await fetch(`${API_URL}/auth/csrf/`, { credentials: "include" });
  return readCookie("csrftoken");
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers: Record<string, string> = { "Content-Type": "application/json", ...((init.headers as Record<string, string>) ?? {}) };
  if (!SAFE_METHODS.has(method)) {
    const token = await csrfToken();
    if (token) headers["X-CSRFToken"] = token;
  }
  const res = await fetch(`${API_URL}${path}`, { credentials: "include", ...init, method, headers });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

/**
 * A readable message from an API error. Django REST Framework sends either {detail: "..."}
 * or field errors like {email: ["..."]} / {items: "..."}; this returns the first one.
 */
export function apiErrorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!(err instanceof ApiError)) return fallback;
  if (err.status === 429) return "Too many attempts. Please wait a minute and try again.";
  const data = err.data;
  if (data && typeof data === "object") {
    const first = "detail" in data ? (data as { detail: unknown }).detail : Object.values(data)[0];
    const message = Array.isArray(first) ? first[0] : first;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}

export function toQueryString(params: Record<string, string | number | string[] | undefined>): string {
  const sp = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === "") continue;
    if (Array.isArray(value)) value.forEach((v) => sp.append(key, v));
    else sp.set(key, String(value));
  }
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

/** Small artificial delay so loading states are visible while using mocks. */
export const mockDelay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
