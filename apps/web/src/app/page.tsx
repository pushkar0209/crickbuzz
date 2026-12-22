"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Search,
  Trophy,
  Activity,
  Users,
  Database,
  ArrowRight,
  RefreshCw,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";
import { useLiveMatch } from "@/hooks/useLiveMatch";

interface Competition {
  id: string;
  key: string;
  name: string;
  shortName: string;
  format: string;
  _count: { matches: number };
}

interface MatchItem {
  id: string;
  format: string;
  status: string;
  startDate: string;
  outcomeText: string | null;
  stage: string | null;
  competition: { id: string; key: string; name: string; shortName: string };
  venue: { id: string; name: string; city: string | null } | null;
  teamA: { id: string; name: string; shortName: string };
  teamB: { id: string; name: string; shortName: string };
  winnerTeam: { id: string; name: string; shortName: string } | null;
  innings: Array<{
    id: string;
    inningsNumber: number;
    battingTeamId: string;
    totalRuns: number;
    totalWickets: number;
    totalOvers: number;
  }>;
}

interface PlayerLeader {
  id: string;
  name: string;
  stat: {
    matches: number;
    runs: number;
    strikeRate: number | null;
    wickets: number;
    economyRate: number | null;
  };
}

interface DatasetStatus {
  totals: {
    competitions: number;
    matches: number;
    teams: number;
    players: number;
    deliveries: number;
  };
}

export default function HomePage() {
  const { user, accessToken } = useAuth();
  const { state: liveState } = useLiveMatch();
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [matches, setMatches] = useState<MatchItem[]>([]);
  const [recommended, setRecommended] = useState<MatchItem[]>([]);
  const [isPersonalized, setIsPersonalized] = useState(false);
  const [topBatters, setTopBatters] = useState<PlayerLeader[]>([]);
  const [topBowlers, setTopBowlers] = useState<PlayerLeader[]>([]);
  const [datasetStatus, setDatasetStatus] = useState<DatasetStatus | null>(null);

  const [format, setFormat] = useState<string>("");
  const [competition, setCompetition] = useState<string>("");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: "12", page: String(page) });
      if (format) params.set("format", format);
      if (competition) params.set("competition", competition);
      if (search.trim()) params.set("q", search.trim());

      const leaderFormat = format || "T20";

      const [compRes, matchRes, batRes, bowlRes, statusRes, feedRes] = await Promise.all([
        apiFetch<{ competitions: Competition[] }>("/api/v1/competitions"),
        apiFetch<{ matches: MatchItem[]; pagination: { totalPages: number } }>(
          `/api/v1/matches?${params.toString()}`
        ),
        apiFetch<{ players: PlayerLeader[] }>(
          `/api/v1/players?format=${leaderFormat}&sortBy=runs`
        ),
        apiFetch<{ players: PlayerLeader[] }>(
          `/api/v1/players?format=${leaderFormat}&sortBy=wickets`
        ),
        apiFetch<DatasetStatus>("/api/v1/dataset/status"),
        apiFetch<{ personalized: boolean; recommendedMatches: MatchItem[] }>(
          "/api/v1/personalized/feed",
          { token: accessToken }
        ),
      ]);

      setCompetitions(compRes.competitions);
      setMatches(matchRes.matches);
      setTotalPages(Math.max(1, matchRes.pagination.totalPages));
      setTopBatters(batRes.players.slice(0, 5));
      setTopBowlers(bowlRes.players.slice(0, 5));
      setDatasetStatus(statusRes);
      setIsPersonalized(feedRes.personalized);
      setRecommended(feedRes.recommendedMatches.slice(0, 3));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load cricket data");
    } finally {
      setLoading(false);
    }
  }, [format, competition, search, page, accessToken]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {/* Hero & Real Dataset Telemetry */}
        <section
          className="rounded-2xl border p-6 sm:p-8"
          style={{
            backgroundColor: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-2xl">
              <div
                className="mb-3 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-wider"
                style={{
                  borderColor: "var(--border)",
                  backgroundColor: "var(--surface-muted)",
                  color: "var(--accent)",
                }}
              >
                <Database className="h-3.5 w-3.5" />
                Verified Cricsheet Historical Platform
              </div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
                Every ball, every innings, real cricket intelligence.
              </h1>
              <p className="mt-2 text-sm sm:text-base" style={{ color: "var(--text-muted)" }}>
                Explore normalized ball-by-ball records across IPL, T20Is, ODIs, Test matches,
                WPL, BBL, PSL, and CPL with verified statistics.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              {[
                {
                  label: "Matches",
                  value: datasetStatus?.totals.matches.toLocaleString() ?? "—",
                  icon: Trophy,
                },
                {
                  label: "Deliveries",
                  value: datasetStatus?.totals.deliveries.toLocaleString() ?? "—",
                  icon: Activity,
                },
                {
                  label: "Players",
                  value: datasetStatus?.totals.players.toLocaleString() ?? "—",
                  icon: Users,
                },
                {
                  label: "Competitions",
                  value: datasetStatus?.totals.competitions.toLocaleString() ?? "—",
                  icon: Database,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border p-3.5"
                  style={{
                    borderColor: "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                  }}
                >
                  <div className="flex items-center gap-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                    <stat.icon className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                    {stat.label}
                  </div>
                  <div className="mt-1 text-xl font-bold tabular-nums">{stat.value}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Live Demo Match Banner */}
        {liveState && liveState.innings[liveState.currentInningsIndex] && (
          <Link
            href="/live"
            className="mt-6 flex flex-col gap-3 rounded-2xl border p-5 transition hover:-translate-y-0.5 sm:flex-row sm:items-center sm:justify-between"
            style={{
              backgroundColor: "color-mix(in srgb, var(--accent) 10%, var(--surface))",
              borderColor: "var(--accent)",
            }}
          >
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                <span className="h-2 w-2 rounded-full bg-red-500 animate-ping" />
                Live Match Centre • {liveState.format}
              </div>
              <div className="mt-1 text-lg font-extrabold">
                {liveState.teamA.name} vs {liveState.teamB.name}
              </div>
              <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                {liveState.outcomeText ?? "Live ball-by-ball updates via WebSocket"}
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right font-mono">
                <div className="text-xs font-semibold" style={{ color: "var(--text-muted)" }}>
                  {liveState.innings[liveState.currentInningsIndex].battingTeamName}
                </div>
                <div className="text-2xl font-black tabular-nums">
                  {liveState.innings[liveState.currentInningsIndex].runs}/
                  {liveState.innings[liveState.currentInningsIndex].wickets}{" "}
                  <span className="text-sm font-normal">
                    ({liveState.innings[liveState.currentInningsIndex].oversText} ov)
                  </span>
                </div>
              </div>
              <span
                className="rounded-xl px-4 py-2 text-xs font-bold text-white"
                style={{ backgroundColor: "var(--accent)" }}
              >
                Watch Live
              </span>
            </div>
          </Link>
        )}

        {/* Personalized Feed Strip */}
        {user && isPersonalized && recommended.length > 0 && (
          <section className="mt-6">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                <Sparkles className="h-4 w-4" /> For You (Favorites)
              </h2>
              <Link href="/onboarding" className="text-xs underline" style={{ color: "var(--text-muted)" }}>
                Edit preferences
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {recommended.map((m) => (
                <Link
                  key={m.id}
                  href={`/matches/${m.id}`}
                  className="rounded-xl border p-3.5 transition hover:-translate-y-0.5"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <div className="text-xs font-semibold" style={{ color: "var(--accent)" }}>
                    {m.competition.shortName}
                  </div>
                  <div className="mt-1 font-bold text-sm">
                    {m.teamA.shortName} vs {m.teamB.shortName}
                  </div>
                  <div className="mt-1 truncate text-xs" style={{ color: "var(--gold)" }}>
                    {m.outcomeText}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Search & Filters */}
        <section className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search teams, venues, or competitions..."
              aria-label="Search matches"
              className="w-full rounded-xl border py-2.5 pl-10 pr-4 text-sm outline-none focus:ring-2"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["", "T20", "ODI", "TEST"] as const).map((fmt) => (
              <button
                key={fmt || "ALL"}
                type="button"
                onClick={() => {
                  setFormat(fmt);
                  setPage(1);
                }}
                className="rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
                style={{
                  borderColor: format === fmt ? "var(--accent)" : "var(--border)",
                  backgroundColor: format === fmt ? "var(--accent)" : "var(--surface)",
                  color: format === fmt ? "#ffffff" : "var(--text)",
                }}
              >
                {fmt || "All Formats"}
              </button>
            ))}

            <select
              value={competition}
              onChange={(e) => {
                setCompetition(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by competition"
              className="rounded-xl border px-3 py-2 text-xs font-medium outline-none"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <option value="">All Competitions</option>
              {competitions.map((c) => (
                <option key={c.id} value={c.key}>
                  {c.shortName} ({c._count.matches})
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Error Recovery State */}
        {error && (
          <div
            className="mt-6 flex items-center justify-between rounded-xl border p-4 text-sm"
            style={{
              borderColor: "#ef4444",
              backgroundColor: "color-mix(in srgb, #ef4444 10%, transparent)",
            }}
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={loadDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold"
              style={{ borderColor: "var(--border)" }}
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry
            </button>
          </div>
        )}

        {/* Main Content Grid */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Matches List */}
          <div className="lg:col-span-2">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight">Recent &amp; Historical Matches</h2>
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Page {page} of {totalPages}
              </span>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-44 animate-pulse rounded-2xl border p-4"
                    style={{
                      backgroundColor: "var(--surface)",
                      borderColor: "var(--border)",
                    }}
                  />
                ))}
              </div>
            ) : matches.length === 0 ? (
              <div
                className="rounded-2xl border p-10 text-center"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)",
                }}
              >
                <p className="font-semibold">No matches found</p>
                <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                  Try clearing your search or selecting another format or competition.
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {matches.map((m) => {
                    const innA = m.innings.find((i) => i.battingTeamId === m.teamA.id);
                    const innB = m.innings.find((i) => i.battingTeamId === m.teamB.id);
                    return (
                      <Link
                        key={m.id}
                        href={`/matches/${m.id}`}
                        className="group flex flex-col justify-between rounded-2xl border p-4 transition hover:-translate-y-0.5"
                        style={{
                          backgroundColor: "var(--surface)",
                          borderColor: "var(--border)",
                        }}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span
                              className="rounded-md px-2 py-0.5 font-semibold"
                              style={{
                                backgroundColor: "var(--surface-muted)",
                                color: "var(--accent)",
                              }}
                            >
                              {m.competition.shortName}
                            </span>
                            <span style={{ color: "var(--text-muted)" }}>
                              {new Date(m.startDate).toLocaleDateString()}
                            </span>
                          </div>

                          <div className="mt-3 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">{m.teamA.name}</span>
                              <span className="font-mono text-sm font-bold tabular-nums">
                                {innA
                                  ? `${innA.totalRuns}/${innA.totalWickets} (${innA.totalOvers})`
                                  : "—"}
                              </span>
                            </div>
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">{m.teamB.name}</span>
                              <span className="font-mono text-sm font-bold tabular-nums">
                                {innB
                                  ? `${innB.totalRuns}/${innB.totalWickets} (${innB.totalOvers})`
                                  : "—"}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div
                          className="mt-4 flex items-center justify-between border-t pt-3 text-xs"
                          style={{ borderColor: "var(--border)" }}
                        >
                          <span className="truncate pr-2 font-medium" style={{ color: "var(--gold)" }}>
                            {m.outcomeText ?? m.status}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 transition group-hover:translate-x-0.5" />
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="mt-6 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Prev
                    </button>
                    <span className="text-xs font-mono">
                      {page} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold disabled:opacity-40"
                      style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Leaders Sidebar */}
          <aside className="space-y-6">
            <div
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                Top Run Scorers ({format || "T20"})
              </h3>
              <div className="mt-3 space-y-2.5">
                {topBatters.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    No batting statistics computed yet.
                  </p>
                ) : (
                  topBatters.map((p, idx) => (
                    <Link
                      key={p.id}
                      href={`/players/${p.id}`}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-sm transition hover:opacity-80"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>
                          #{idx + 1}
                        </span>
                        <span className="truncate font-medium">{p.name}</span>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className="font-bold">{p.stat.runs}</span>{" "}
                        <span style={{ color: "var(--text-muted)" }}>
                          (SR {p.stat.strikeRate ?? "—"})
                        </span>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div
              className="rounded-2xl border p-5"
              style={{
                backgroundColor: "var(--surface)",
                borderColor: "var(--border)",
              }}
            >
              <h3 className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--gold)" }}>
                Top Wicket Takers ({format || "T20"})
              </h3>
              <div className="mt-3 space-y-2.5">
                {topBowlers.length === 0 ? (
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    No bowling statistics computed yet.
                  </p>
                ) : (
                  topBowlers.map((p, idx) => (
                    <Link
                      key={p.id}
                      href={`/players/${p.id}`}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-sm transition hover:opacity-80"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span className="text-xs font-bold" style={{ color: "var(--text-muted)" }}>
                          #{idx + 1}
                        </span>
                        <span className="truncate font-medium">{p.name}</span>
                      </div>
                      <div className="text-right font-mono text-xs tabular-nums">
                        <span className="font-bold">{p.stat.wickets} wkts</span>{" "}
                        <span style={{ color: "var(--text-muted)" }}>
                          (Econ {p.stat.economyRate ?? "—"})
                        </span>
                      </div>
                    </Link>
                  ))
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}
