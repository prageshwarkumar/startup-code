const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(/\/$/, "");
const TOKEN_KEY = "sc_token";

export const tokenStore = {
  get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } },
  set: (t: string) => { try { localStorage.setItem(TOKEN_KEY, t); } catch { /* storage blocked */ } },
  clear: () => { try { localStorage.removeItem(TOKEN_KEY); } catch { /* storage blocked */ } },
};

/** Turn a relative backend path (/media/..., /api/downloads/file?...) into a full URL. */
export const assetUrl = (p?: string | null) => (p ? (/^https?:/.test(p) ? p : BASE + p) : null);

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: (() => void) | null) => { onUnauthorized = fn; };

function messageFrom(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length) {
    const first = detail[0] as { msg?: string; loc?: (string | number)[] };
    const field = first.loc?.filter((x) => x !== "body").join(".");
    const msg = (first.msg ?? fallback).replace(/^Value error, /, "");
    return field ? `${field}: ${msg}` : msg;
  }
  return fallback;
}

async function request<T>(method: string, path: string, opts: { body?: unknown; form?: FormData; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token && opts.auth !== false) headers.Authorization = `Bearer ${token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.body); }

  let res: Response;
  try { res = await fetch(BASE + path, { method, headers, body }); }
  catch { throw new ApiError(0, "Can't reach the server. Check your connection and try again."); }

  if (res.status === 204) return undefined as T;
  let data: unknown = null;
  try { data = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok) {
    if (res.status === 401 && token && opts.auth !== false) { tokenStore.clear(); onUnauthorized?.(); }
    throw new ApiError(res.status, messageFrom(data, res.status === 429 ? "Too many attempts. Wait a minute and try again." : `Request failed (${res.status})`));
  }
  return data as T;
}

const qs = (params?: Record<string, string | number | boolean | undefined | null>) => {
  if (!params) return "";
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") s.set(k, String(v)); });
  const out = s.toString();
  return out ? `?${out}` : "";
};

export const api = {
  get: <T,>(path: string, params?: Record<string, string | number | boolean | undefined | null>) => request<T>("GET", path + qs(params)),
  post: <T,>(path: string, body?: unknown) => request<T>("POST", path, { body }),
  patch: <T,>(path: string, body?: unknown) => request<T>("PATCH", path, { body }),
  del: <T,>(path: string) => request<T>("DELETE", path),
  upload: <T,>(path: string, form: FormData) => request<T>("POST", path, { form }),
};

/** Ask the server for a short-lived link (it re-checks the purchase), then start the file download. */
export async function downloadBook(bookId: number) {
  const { url } = await api.post<{ url: string; expires_in: number }>(`/api/downloads/${bookId}/link`);
  window.location.assign(assetUrl(url)!);
}
