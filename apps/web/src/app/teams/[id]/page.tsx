"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface TeamDetail {
  id: string;
  name: string;
  shortName: string;
  teamType: string;
  stats: Array<{
    format: string;
    matches: number;
    wins: number;
    losses: number;
    ties: number;
    noResults: number;
    winPct: number;
    averageScore: number | null;
    highestTotal: number;
    lowestTotal: number | null;
  }>;
}

interface RecentMatch {
  id: string;
  format: string;
  startDate: string;
  outcomeText: string | null;
  competition: { shortName: string };
  teamA: { name: string };
  teamB: { name: string };
}

export default function TeamDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [team, setTeam] = useState<TeamDetail | null>(null);
  const [recentMatches, setRecentMatches] = useState<RecentMatch[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ team: TeamDetail; recentMatches: RecentMatch[] }>(`/api/v1/teams/${id}`)
      .then((res) => {
        setTeam(res.team);
        setRecentMatches(res.recentMatches);
      })
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Link
          href="/teams"
          className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
          style={{ color: "var(--accent)" }}
        >
          <ArrowLeft className="h-4 w-4" /> All Teams
        </Link>

        {loading || !team ? (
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
              <h1 className="text-3xl font-extrabold">{team.name}</h1>
              <p className="mt-1 text-xs uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                {team.shortName} • {team.teamType}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {team.stats.map((s) => (
                  <div
                    key={s.format}
                    className="rounded-xl border p-4"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
                  >
                    <div className="text-xs font-bold uppercase" style={{ color: "var(--accent)" }}>
                      {s.format}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-y-1.5 text-xs">
                      <span style={{ color: "var(--text-muted)" }}>Matches:</span>
                      <span className="text-right font-bold">{s.matches}</span>
                      <span style={{ color: "var(--text-muted)" }}>W / L / T:</span>
                      <span className="text-right font-bold">
                        {s.wins} / {s.losses} / {s.ties}
                      </span>
                      <span style={{ color: "var(--text-muted)" }}>Win %:</span>
                      <span className="text-right font-bold">{s.winPct}%</span>
                      <span style={{ color: "var(--text-muted)" }}>Avg Score:</span>
                      <span className="text-right font-bold">{s.averageScore ?? "—"}</span>
                      <span style={{ color: "var(--text-muted)" }}>High / Low:</span>
                      <span className="text-right font-bold">
                        {s.highestTotal} / {s.lowestTotal ?? "—"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h2 className="mb-3 text-lg font-bold">Recent Matches</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {recentMatches.map((m) => (
                  <Link
                    key={m.id}
                    href={`/matches/${m.id}`}
                    className="rounded-xl border p-4 transition hover:-translate-y-0.5"
                    style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <div className="flex justify-between text-xs" style={{ color: "var(--text-muted)" }}>
                      <span>{m.competition.shortName}</span>
                      <span>{new Date(m.startDate).toLocaleDateString()}</span>
                    </div>
                    <div className="mt-1.5 font-semibold">
                      {m.teamA.name} vs {m.teamB.name}
                    </div>
                    <div className="mt-1 text-xs" style={{ color: "var(--gold)" }}>
                      {m.outcomeText}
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
