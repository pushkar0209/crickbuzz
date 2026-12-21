"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface PlayerDetail {
  id: string;
  name: string;
  cricsheetId: string | null;
  stats: Array<{
    format: string;
    matches: number;
    inningsBatted: number;
    runs: number;
    highestScore: number;
    battingAverage: number | null;
    strikeRate: number | null;
    hundreds: number;
    fifties: number;
    fours: number;
    sixes: number;
    wickets: number;
    economyRate: number | null;
    bowlingAverage: number | null;
    bestBowlingWickets: number;
    bestBowlingRuns: number;
  }>;
}

interface RecentBatting {
  id: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  isNotOut: boolean;
  match: {
    id: string;
    startDate: string;
    teamA: { shortName: string };
    teamB: { shortName: string };
    competition: { shortName: string };
  };
}

export default function PlayerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [player, setPlayer] = useState<PlayerDetail | null>(null);
  const [recentBatting, setRecentBatting] = useState<RecentBatting[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ player: PlayerDetail; recentBatting: RecentBatting[] }>(`/api/v1/players/${id}`)
      .then((res) => {
        setPlayer(res.player);
        setRecentBatting(res.recentBatting);
      })
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Link
          href="/players"
          className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
          style={{ color: "var(--accent)" }}
        >
          <ArrowLeft className="h-4 w-4" /> All Players
        </Link>

        {loading || !player ? (
          <div
            className="mt-6 h-48 animate-pulse rounded-2xl border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          />
        ) : (
          <div className="mt-6 space-y-6">
            <section
              className="rounded-2xl border p-6"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h1 className="text-3xl font-extrabold">{player.name}</h1>
              {player.cricsheetId && (
                <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
                  Cricsheet Registry ID: {player.cricsheetId}
                </p>
              )}

              <div className="mt-6 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr
                      className="border-b text-xs uppercase"
                      style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
                    >
                      <th className="py-2">Format</th>
                      <th className="py-2 text-right">Mat</th>
                      <th className="py-2 text-right">Runs</th>
                      <th className="py-2 text-right">HS</th>
                      <th className="py-2 text-right">Avg</th>
                      <th className="py-2 text-right">SR</th>
                      <th className="py-2 text-right">50/100</th>
                      <th className="py-2 text-right">Wkts</th>
                      <th className="py-2 text-right">Econ</th>
                      <th className="py-2 text-right">Best</th>
                    </tr>
                  </thead>
                  <tbody>
                    {player.stats.map((s) => (
                      <tr key={s.format} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                        <td className="py-2.5 font-bold" style={{ color: "var(--accent)" }}>
                          {s.format}
                        </td>
                        <td className="py-2.5 text-right font-mono">{s.matches}</td>
                        <td className="py-2.5 text-right font-mono font-bold">{s.runs}</td>
                        <td className="py-2.5 text-right font-mono">{s.highestScore}</td>
                        <td className="py-2.5 text-right font-mono">{s.battingAverage ?? "—"}</td>
                        <td className="py-2.5 text-right font-mono">{s.strikeRate ?? "—"}</td>
                        <td className="py-2.5 text-right font-mono">
                          {s.fifties}/{s.hundreds}
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold">{s.wickets}</td>
                        <td className="py-2.5 text-right font-mono">{s.economyRate ?? "—"}</td>
                        <td className="py-2.5 text-right font-mono">
                          {s.bestBowlingWickets > 0
                            ? `${s.bestBowlingWickets}/${s.bestBowlingRuns}`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section
              className="rounded-2xl border p-6"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 text-lg font-bold">Recent Batting Innings</h2>
              <div className="space-y-2">
                {recentBatting.map((b) => (
                  <Link
                    key={b.id}
                    href={`/matches/${b.match.id}`}
                    className="flex items-center justify-between rounded-xl px-4 py-2.5 text-sm transition hover:opacity-80"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <div>
                      <span className="font-semibold">
                        {b.match.teamA.shortName} vs {b.match.teamB.shortName}
                      </span>
                      <span className="ml-2 text-xs" style={{ color: "var(--text-muted)" }}>
                        {b.match.competition.shortName} •{" "}
                        {new Date(b.match.startDate).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="font-mono font-bold">
                      {b.runs}
                      {b.isNotOut ? "*" : ""} ({b.balls})
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
