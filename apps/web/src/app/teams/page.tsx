"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Shield } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface TeamItem {
  id: string;
  name: string;
  shortName: string;
  teamType: string;
  stats: Array<{
    format: string;
    matches: number;
    wins: number;
    winPct: number;
    highestTotal: number;
  }>;
}

export default function TeamsPage() {
  const [teams, setTeams] = useState<TeamItem[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const url = q.trim() ? `/api/v1/teams?q=${encodeURIComponent(q.trim())}` : "/api/v1/teams";
    apiFetch<{ teams: TeamItem[] }>(url)
      .then((res) => setTeams(res.teams))
      .finally(() => setLoading(false));
  }, [q]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-extrabold">Teams Directory</h1>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              Explore win percentages, highest totals, and match history across formats.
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
              placeholder="Filter teams..."
              className="w-full rounded-xl border py-2 pl-9 pr-3 text-sm outline-none"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            />
          </div>
        </div>

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl border"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              />
            ))}
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((t) => {
              const primaryStat = t.stats[0];
              return (
                <Link
                  key={t.id}
                  href={`/teams/${t.id}`}
                  className="rounded-2xl border p-5 transition hover:-translate-y-0.5"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold"
                        style={{ backgroundColor: "var(--surface-muted)", color: "var(--accent)" }}
                      >
                        <Shield className="h-4 w-4" />
                      </div>
                      <div>
                        <div className="font-bold">{t.name}</div>
                        <div className="text-xs uppercase" style={{ color: "var(--text-muted)" }}>
                          {t.shortName} • {t.teamType}
                        </div>
                      </div>
                    </div>
                  </div>
                  {primaryStat && (
                    <div
                      className="mt-4 grid grid-cols-3 gap-2 rounded-xl p-2.5 text-center text-xs"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <div>
                        <div style={{ color: "var(--text-muted)" }}>Matches</div>
                        <div className="font-bold">{primaryStat.matches}</div>
                      </div>
                      <div>
                        <div style={{ color: "var(--text-muted)" }}>Win %</div>
                        <div className="font-bold">{primaryStat.winPct}%</div>
                      </div>
                      <div>
                        <div style={{ color: "var(--text-muted)" }}>High</div>
                        <div className="font-bold">{primaryStat.highestTotal}</div>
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
