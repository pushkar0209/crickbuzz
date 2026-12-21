"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, User } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface PlayerItem {
  id: string;
  name: string;
  stat?: {
    format: string;
    matches: number;
    runs: number;
    strikeRate: number | null;
    wickets: number;
    economyRate: number | null;
  };
  stats?: Array<{
    format: string;
    matches: number;
    runs: number;
    wickets: number;
  }>;
}

export default function PlayersPage() {
  const [players, setPlayers] = useState<PlayerItem[]>([]);
  const [q, setQ] = useState("");
  const [format, setFormat] = useState<"T20" | "ODI" | "TEST">("T20");
  const [sortBy, setSortBy] = useState<"runs" | "wickets">("runs");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = q.trim()
      ? `/api/v1/players?q=${encodeURIComponent(q.trim())}`
      : `/api/v1/players?format=${format}&sortBy=${sortBy}`;

    apiFetch<{ players: PlayerItem[] }>(url)
      .then((res) => setPlayers(res.players))
      .finally(() => setLoading(false));
  }, [q, format, sortBy]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold">Player Intelligence</h1>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              Verified career statistics calculated directly from ball-by-ball deliveries.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search players by name..."
              className="w-full rounded-xl border py-2 pl-9 pr-3 text-sm outline-none"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            />
          </div>
        </div>

        {!q.trim() && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {(["T20", "ODI", "TEST"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className="rounded-xl border px-3.5 py-1.5 text-xs font-semibold"
                style={{
                  borderColor: format === fmt ? "var(--accent)" : "var(--border)",
                  backgroundColor: format === fmt ? "var(--accent)" : "var(--surface)",
                  color: format === fmt ? "#fff" : "var(--text)",
                }}
              >
                {fmt}
              </button>
            ))}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "runs" | "wickets")}
              className="rounded-xl border px-3 py-1.5 text-xs font-medium"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <option value="runs">Top Run Scorers</option>
              <option value="wickets">Top Wicket Takers</option>
            </select>
          </div>
        )}

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              />
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {players.map((p) => {
              const s = p.stat ?? p.stats?.[0];
              return (
                <Link
                  key={p.id}
                  href={`/players/${p.id}`}
                  className="rounded-2xl border p-4 transition hover:-translate-y-0.5"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: "var(--surface-muted)", color: "var(--accent)" }}
                    >
                      <User className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="font-bold">{p.name}</div>
                      <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {s ? `${s.matches} matches` : "Profile"}
                      </div>
                    </div>
                  </div>
                  {s && (
                    <div
                      className="mt-3 grid grid-cols-2 gap-2 rounded-xl p-2.5 text-xs"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <div>
                        <span style={{ color: "var(--text-muted)" }}>Runs: </span>
                        <span className="font-bold">{s.runs}</span>
                      </div>
                      <div>
                        <span style={{ color: "var(--text-muted)" }}>Wickets: </span>
                        <span className="font-bold">{s.wickets}</span>
                      </div>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
