import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, setUnauthorizedHandler, tokenStore } from "../lib/api";
import type { TokenOut, User } from "../types";

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  setSession: (t: TokenOut) => void;
  setUser: (u: User) => void;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(!!tokenStore.get());

  useEffect(() => {
    setUnauthorizedHandler(() => setUser(null));
    if (!tokenStore.get()) return;
    api.get<User>("/api/auth/me")
      .then(setUser)
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
    return () => setUnauthorizedHandler(null);
  }, []);

  const setSession = useCallback((t: TokenOut) => { tokenStore.set(t.access_token); setUser(t.user); }, []);

  const value = useMemo<AuthState>(() => ({
    user, loading, setSession, setUser,
    login: async (email, password) => {
      const t = await api.post<TokenOut>("/api/auth/login", { email, password });
      setSession(t); return t.user;
    },
    register: async (name, email, password) => {
      const t = await api.post<TokenOut>("/api/auth/register", { name, email, password });
      setSession(t); return t.user;
    },
    logout: async () => {
      try { await api.post("/api/auth/logout"); } catch { /* token may already be invalid */ }
      tokenStore.clear(); setUser(null);
    },
  }), [user, loading, setSession]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
