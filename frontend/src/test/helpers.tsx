import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../auth/AuthContext";
import { ToastProvider } from "../components/Toast";

export interface Call { method: string; path: string; body?: unknown }
type Handler = (call: Call) => { status?: number; json?: unknown } | undefined;

export const book = (o: Record<string, unknown> = {}) => ({
  id: 1, slug: "python-foundations", title: "Python Foundations", author: "A. Author", description: "A solid intro to Python.",
  category: { id: 1, name: "Python Programming", slug: "python-programming", book_count: 1 }, price_inr: 299, pages: 180, language: "English",
  level: "beginner", preview_urls: [], is_featured: true, created_at: "2026-12-01T10:00:00Z", ...o,
});
export const cats = [{ id: 1, name: "Python Programming", slug: "python-programming", description: null, book_count: 1 }];
export const user = { id: 5, name: "Asha Verma", email: "asha@example.com", role: "user", created_at: "2026-12-01T10:00:00Z" };

/** Replace fetch with a router; returns the list of calls made. Unhandled calls fail loudly. */
export function mockApi(extra: Handler = () => undefined) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const call: Call = { method: init?.method ?? "GET", path: String(url), body: init?.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(call);
    let r = extra(call);
    if (!r) {
      const p = call.path.split("?")[0];
      if (p === "/api/categories") r = { json: cats };
      else if (p === "/api/books") r = { json: { items: [book()], total: 1, page: 1, page_size: 12 } };
      else if (p === "/api/auth/me") r = { json: user };
    }
    if (!r) throw new Error(`Unmocked request: ${call.method} ${call.path}`);
    const status = r.status ?? 200;
    return { ok: status < 400, status, json: async () => r!.json } as Response;
  }));
  return calls;
}

export function renderAt(path: string, opts: { token?: boolean } = {}) {
  if (opts.token) localStorage.setItem("sc_token", "tok"); else localStorage.removeItem("sc_token");
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider><AuthProvider><App /></AuthProvider></ToastProvider>
    </MemoryRouter>,
  );
}
