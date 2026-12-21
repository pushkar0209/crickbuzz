"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, MapPin, Award, Coins } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface MatchDetail {
  id: string;
  format: string;
  startDate: string;
  outcomeText: string | null;
  playerOfMatchName: string | null;
  tossDecision: string | null;
  competition: { name: string; shortName: string };
  venue: { name: string; city: string | null } | null;
  teamA: { id: string; name: string };
  teamB: { id: string; name: string };
  tossWinner: { name: string } | null;
  provenance: { sourceName: string; sourceIdentifier: string; attributionText: string } | null;
  innings: Array<{
    id: string;
    inningsNumber: number;
    totalRuns: number;
    totalWickets: number;
    totalOvers: number;
    extrasTotal: number;
    wides: number;
    noballs: number;
    byes: number;
    legbyes: number;
    penalty: number;
    battingTeam: { name: string };
    battingCards: Array<{
      id: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      strikeRate: number;
      isNotOut: boolean;
      dismissalText: string | null;
      player: { id: string; name: string };
    }>;
    bowlingCards: Array<{
      id: string;
      overs: number;
      maidens: number;
      runsConceded: number;
      wickets: number;
      economy: number;
      player: { id: string; name: string };
    }>;
    wickets: Array<{
      id: string;
      wicketNo: number;
      teamScore: number;
      overDecimal: number;
      kind: string;
      playerOut: { id: string; name: string };
    }>;
    overSummaries: Array<{
      over: number;
      runs: number;
      wickets: number;
      fours: number;
      sixes: number;
      cumulativeRuns: number;
    }>;
  }>;
}

export default function MatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [match, setMatch] = useState<MatchDetail | null>(null);
  const [activeInnings, setActiveInnings] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ match: MatchDetail }>(`/api/v1/matches/${id}`)
      .then((res) => setMatch(res.match))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load match"))
      .finally(() => setLoading(false));
  }, [id]);

  const currentInn = match?.innings[activeInnings];
  const maxOverRuns = currentInn?.overSummaries?.length
    ? Math.max(...currentInn.overSummaries.map((o) => o.runs), 1)
    : 1;

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
          style={{ color: "var(--accent)" }}
        >
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </Link>

        {loading ? (
          <div
            className="mt-6 h-64 animate-pulse rounded-2xl border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          />
        ) : error || !match ? (
          <div className="mt-6 rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-sm">
            {error ?? "Match not found"}
          </div>
        ) : (
          <div className="mt-6 space-y-6">
            <section
              className="rounded-2xl border p-6"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className="rounded-md px-2.5 py-1 font-semibold"
                  style={{ backgroundColor: "var(--surface-muted)", color: "var(--accent)" }}
                >
                  {match.competition.name} • {match.format}
                </span>
                <span style={{ color: "var(--text-muted)" }}>
                  {new Date(match.startDate).toLocaleDateString()}
                </span>
              </div>

              <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">
                <Link href={`/teams/${match.teamA.id}`} className="hover:underline">
                  {match.teamA.name}
                </Link>{" "}
                vs{" "}
                <Link href={`/teams/${match.teamB.id}`} className="hover:underline">
                  {match.teamB.name}
                </Link>
              </h1>

              {match.outcomeText && (
                <p className="mt-2 font-semibold" style={{ color: "var(--gold)" }}>
                  {match.outcomeText}
                </p>
              )}

              <div
                className="mt-4 flex flex-wrap gap-4 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                {match.venue && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {match.venue.name}
                    {match.venue.city ? `, ${match.venue.city}` : ""}
                  </span>
                )}
                {match.tossWinner && (
                  <span className="inline-flex items-center gap-1">
                    <Coins className="h-3.5 w-3.5" />
                    Toss: {match.tossWinner.name} ({match.tossDecision})
                  </span>
                )}
                {match.playerOfMatchName && (
                  <span className="inline-flex items-center gap-1">
                    <Award className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />
                    Player of the Match: {match.playerOfMatchName}
                  </span>
                )}
              </div>
            </section>

            {/* Innings Tabs */}
            {match.innings.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {match.innings.map((inn, idx) => (
                  <button
                    key={inn.id}
                    type="button"
                    onClick={() => setActiveInnings(idx)}
                    className="rounded-xl border px-4 py-2 text-sm font-semibold transition"
                    style={{
                      borderColor: activeInnings === idx ? "var(--accent)" : "var(--border)",
                      backgroundColor:
                        activeInnings === idx ? "var(--accent)" : "var(--surface)",
                      color: activeInnings === idx ? "#ffffff" : "var(--text)",
                    }}
                  >
                    {inn.battingTeam.name}: {inn.totalRuns}/{inn.totalWickets} ({inn.totalOvers} ov)
                  </button>
                ))}
              </div>
            )}

            {currentInn && (
              <>
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {/* Batting Table */}
                  <div
                    className="overflow-x-auto rounded-2xl border p-5"
                    style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <h2 className="mb-3 text-base font-bold">
                      {currentInn.battingTeam.name} Batting
                    </h2>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>
                          <th className="py-2">Batter</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">B</th>
                          <th className="py-2 text-right">4s</th>
                          <th className="py-2 text-right">6s</th>
                          <th className="py-2 text-right">SR</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentInn.battingCards.map((b) => (
                          <tr key={b.id} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                            <td className="py-2 pr-2">
                              <Link href={`/players/${b.player.id}`} className="font-medium hover:underline">
                                {b.player.name}
                              </Link>
                              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                                {b.isNotOut ? "not out" : b.dismissalText ?? "out"}
                              </div>
                            </td>
                            <td className="py-2 text-right font-mono font-bold">{b.runs}</td>
                            <td className="py-2 text-right font-mono">{b.balls}</td>
                            <td className="py-2 text-right font-mono">{b.fours}</td>
                            <td className="py-2 text-right font-mono">{b.sixes}</td>
                            <td className="py-2 text-right font-mono">{b.strikeRate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <div
                      className="mt-3 flex flex-wrap justify-between border-t pt-3 text-xs"
                      style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}
                    >
                      <span>
                        Extras: <strong className="font-mono">{currentInn.extrasTotal}</strong> (wd{" "}
                        {currentInn.wides}, nb {currentInn.noballs}, b {currentInn.byes}, lb{" "}
                        {currentInn.legbyes})
                      </span>
                      <span>
                        Total:{" "}
                        <strong className="font-mono">
                          {currentInn.totalRuns}/{currentInn.totalWickets} ({currentInn.totalOvers} ov)
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Bowling Table */}
                  <div
                    className="overflow-x-auto rounded-2xl border p-5"
                    style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <h2 className="mb-3 text-base font-bold">Bowling</h2>
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>
                          <th className="py-2">Bowler</th>
                          <th className="py-2 text-right">O</th>
                          <th className="py-2 text-right">M</th>
                          <th className="py-2 text-right">R</th>
                          <th className="py-2 text-right">W</th>
                          <th className="py-2 text-right">Econ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {currentInn.bowlingCards.map((bw) => (
                          <tr key={bw.id} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                            <td className="py-2 pr-2 font-medium">
                              <Link href={`/players/${bw.player.id}`} className="hover:underline">
                                {bw.player.name}
                              </Link>
                            </td>
                            <td className="py-2 text-right font-mono">{bw.overs}</td>
                            <td className="py-2 text-right font-mono">{bw.maidens}</td>
                            <td className="py-2 text-right font-mono">{bw.runsConceded}</td>
                            <td className="py-2 text-right font-mono font-bold">{bw.wickets}</td>
                            <td className="py-2 text-right font-mono">{bw.economy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Over-by-Over Run Progression */}
                {currentInn.overSummaries?.length > 0 && (
                  <section
                    className="rounded-2xl border p-5"
                    style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <h2 className="mb-4 text-base font-bold">Over-by-Over Run Progression</h2>
                    <div className="flex items-end gap-1.5 overflow-x-auto pb-2" style={{ minHeight: 140 }}>
                      {currentInn.overSummaries.map((ov) => {
                        const pct = Math.max(8, Math.round((ov.runs / maxOverRuns) * 100));
                        return (
                          <div key={ov.over} className="flex min-w-[24px] flex-1 flex-col items-center gap-1">
                            <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                              {ov.runs}
                            </span>
                            <div className="flex h-24 w-full items-end">
                              <div
                                className="w-full rounded-t-md transition-all"
                                style={{
                                  height: `${pct}%`,
                                  backgroundColor: ov.wickets > 0 ? "var(--gold)" : "var(--accent)",
                                }}
                                title={`Over ${ov.over}: ${ov.runs} runs, ${ov.wickets} wicket(s)`}
                              />
                            </div>
                            <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                              {ov.over}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Fall of Wickets */}
                {currentInn.wickets?.length > 0 && (
                  <section
                    className="rounded-2xl border p-5"
                    style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                  >
                    <h2 className="mb-3 text-base font-bold">Fall of Wickets</h2>
                    <div className="flex flex-wrap gap-2">
                      {currentInn.wickets.map((w) => (
                        <div
                          key={w.id}
                          className="rounded-xl border px-3 py-1.5 text-xs"
                          style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
                        >
                          <span className="font-mono font-bold">
                            {w.teamScore}/{w.wicketNo}
                          </span>{" "}
                          <span>({w.playerOut.name}, {w.overDecimal} ov)</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}

            {match.provenance && (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Provenance: {match.provenance.attributionText} (Source ID:{" "}
                {match.provenance.sourceIdentifier})
              </p>
            )}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
