"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface HistoricalStatsResponse {
  format: string;
  topRunScorers: Array<{
    id: string;
    runs: number;
    matches: number;
    battingAverage: number | null;
    strikeRate: number | null;
    player: { id: string; name: string };
  }>;
  topWicketTakers: Array<{
    id: string;
    wickets: number;
    matches: number;
    economyRate: number | null;
    bowlingAverage: number | null;
    player: { id: string; name: string };
  }>;
  bestStrikeRates: Array<{
    id: string;
    runs: number;
    ballsFaced: number;
    strikeRate: number | null;
    player: { id: string; name: string };
  }>;
  bestEconomies: Array<{
    id: string;
    wickets: number;
    oversBowled: number;
    economyRate: number | null;
    player: { id: string; name: string };
  }>;
  teamRankings: Array<{
    id: string;
    matches: number;
    wins: number;
    losses: number;
    winPct: number;
    highestTotal: number;
    team: { id: string; name: string; shortName: string };
  }>;
}

export default function HistoricalStatsPage() {
  const [format, setFormat] = useState<"T20" | "ODI" | "TEST">("T20");
  const [stats, setStats] = useState<HistoricalStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<HistoricalStatsResponse>(`/api/v1/stats/historical?format=${format}`)
      .then(setStats)
      .finally(() => setLoading(false));
  }, [format]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-extrabold">
              <BarChart3 className="h-6 w-6" style={{ color: "var(--accent)" }} />
              Historical Cricket Statistics
            </h1>
            <p className="text-sm" style={{ color: "var(--text-muted)" }}>
              Format-by-format records computed from verified Cricsheet ball-by-ball deliveries.
            </p>
          </div>
          <div className="flex gap-2">
            {(["T20", "ODI", "TEST"] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setFormat(fmt)}
                className="rounded-xl border px-4 py-2 text-xs font-bold"
                style={{
                  borderColor: format === fmt ? "var(--accent)" : "var(--border)",
                  backgroundColor: format === fmt ? "var(--accent)" : "var(--surface)",
                  color: format === fmt ? "#fff" : "var(--text)",
                }}
              >
                {fmt}
              </button>
            ))}
          </div>
        </div>

        {loading || !stats ? (
          <div
            className="h-64 animate-pulse rounded-2xl border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 text-base font-bold" style={{ color: "var(--accent)" }}>
                Top Run Scorers ({format})
              </h2>
              <div className="space-y-2 text-xs">
                {stats.topRunScorers.slice(0, 10).map((s, idx) => (
                  <Link
                    key={s.id}
                    href={`/players/${s.player.id}`}
                    className="flex items-center justify-between rounded-xl px-3.5 py-2 hover:opacity-80"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <span>
                      <strong className="mr-2">#{idx + 1}</strong>
                      {s.player.name}
                    </span>
                    <span className="font-mono">
                      <strong>{s.runs}</strong> runs • Avg {s.battingAverage ?? "—"} • SR {s.strikeRate ?? "—"}
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 text-base font-bold" style={{ color: "var(--gold)" }}>
                Top Wicket Takers ({format})
              </h2>
              <div className="space-y-2 text-xs">
                {stats.topWicketTakers.slice(0, 10).map((s, idx) => (
                  <Link
                    key={s.id}
                    href={`/players/${s.player.id}`}
                    className="flex items-center justify-between rounded-xl px-3.5 py-2 hover:opacity-80"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <span>
                      <strong className="mr-2">#{idx + 1}</strong>
                      {s.player.name}
                    </span>
                    <span className="font-mono">
                      <strong>{s.wickets}</strong> wkts • Avg {s.bowlingAverage ?? "—"} • Econ {s.economyRate ?? "—"}
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            <section
              className="lg:col-span-2 overflow-x-auto rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 text-base font-bold">Team Win % Rankings ({format})</h2>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>
                    <th className="py-2">Team</th>
                    <th className="py-2 text-right">Mat</th>
                    <th className="py-2 text-right">Won</th>
                    <th className="py-2 text-right">Lost</th>
                    <th className="py-2 text-right">Win %</th>
                    <th className="py-2 text-right">Highest</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.teamRankings.map((t) => (
                    <tr key={t.id} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                      <td className="py-2 font-semibold">
                        <Link href={`/teams/${t.team.id}`} className="hover:underline">
                          {t.team.name}
                        </Link>
                      </td>
                      <td className="py-2 text-right font-mono">{t.matches}</td>
                      <td className="py-2 text-right font-mono">{t.wins}</td>
                      <td className="py-2 text-right font-mono">{t.losses}</td>
                      <td className="py-2 text-right font-mono font-bold" style={{ color: "var(--accent)" }}>
                        {t.winPct}%
                      </td>
                      <td className="py-2 text-right font-mono">{t.highestTotal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
