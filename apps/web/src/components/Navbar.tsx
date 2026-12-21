"use client";

import Link from "next/link";
import { Moon, Sun, LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "./Providers";

export function Navbar() {
  const { user, theme, toggleTheme, logout } = useAuth();

  return (
    <header
      className="sticky top-0 z-40 border-b backdrop-blur-md"
      style={{
        backgroundColor: "color-mix(in srgb, var(--surface) 88%, transparent)",
        borderColor: "var(--border)",
      }}
    >
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 group">
          <svg
            width="34"
            height="34"
            viewBox="0 0 36 36"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="36" height="36" rx="10" fill="#059669" />
            <circle cx="18" cy="18" r="9" stroke="#F59E0B" strokeWidth="2.2" />
            <path
              d="M13 13C15.5 16.5 15.5 19.5 13 23M23 13C20.5 16.5 20.5 19.5 23 23"
              stroke="#FFFFFF"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <div>
            <span className="text-lg font-bold tracking-tight">
              KRIKBUZZ <span style={{ color: "var(--accent)" }}>LIVE</span>
            </span>
            <span
              className="block text-[10px] font-medium uppercase tracking-widest"
              style={{ color: "var(--text-muted)" }}
            >
              Cricket Intelligence
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="rounded-lg border p-2 transition hover:opacity-80"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="flex items-center gap-2">
              <div
                className="hidden sm:flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
              >
                <UserIcon className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                <span className="font-medium">{user.displayName}</span>
              </div>
              <button
                type="button"
                onClick={logout}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition hover:opacity-80"
                style={{ borderColor: "var(--border)" }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-lg border px-3 py-1.5 text-sm font-medium transition hover:opacity-80"
                style={{ borderColor: "var(--border)" }}
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-lg px-3.5 py-1.5 text-sm font-semibold text-white transition hover:opacity-90"
                style={{ backgroundColor: "var(--accent)" }}
              >
                Join Free
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
