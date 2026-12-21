"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { apiFetch } from "@/lib/api";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: string;
  reputation: number;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  loading: boolean;
  theme: "dark" | "light";
  toggleTheme: () => void;
  setSession: (user: AuthUser, accessToken: string, refreshToken: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const savedTheme = localStorage.getItem("kb_theme");
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      document.documentElement.classList.toggle("dark", savedTheme === "dark");
    }

    const token = localStorage.getItem("kb_access_token");
    if (!token) {
      setLoading(false);
      return;
    }

    setAccessToken(token);
    apiFetch<{ user: AuthUser }>("/api/v1/auth/me", { token })
      .then((res) => setUser(res.user))
      .catch(() => {
        localStorage.removeItem("kb_access_token");
        localStorage.removeItem("kb_refresh_token");
        setAccessToken(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      localStorage.setItem("kb_theme", next);
      document.documentElement.classList.toggle("dark", next === "dark");
      return next;
    });
  }, []);

  const setSession = useCallback((u: AuthUser, access: string, refresh: string) => {
    localStorage.setItem("kb_access_token", access);
    localStorage.setItem("kb_refresh_token", refresh);
    setAccessToken(access);
    setUser(u);
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem("kb_refresh_token");
    if (refreshToken) {
      await apiFetch("/api/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      }).catch(() => {});
    }
    localStorage.removeItem("kb_access_token");
    localStorage.removeItem("kb_refresh_token");
    setAccessToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, loading, theme, toggleTheme, setSession, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within Providers");
  return ctx;
}
