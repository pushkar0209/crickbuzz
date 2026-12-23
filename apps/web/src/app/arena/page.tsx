"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Trophy, Award, Flame, CheckCircle2, Lock } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";

interface LeaderRow {
  rank: number;
  id: string;
  username: string;
  displayName: string;
  fanPoints: number;
  predictionStreak: number;
  bestStreak: number;
  accuracyPct: number;
  badgesCount: number;
}

interface AchievementItem {
  id: string;
  key: string;
  name: string;
  description: string;
  pointsBonus: number;
  unlocked: boolean;
}

interface PredictionItem {
  id: string;
  type: string;
  targetOver: number;
  predictedValue: string;
  pointsAwarded: number;
  status: string;
  createdAt: string;
}

export default function ArenaPage() {
  const { user, accessToken } = useAuth();
  const [leaders, setLeaders] = useState<LeaderRow[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{ leaderboard: LeaderRow[] }>("/api/v1/arena/leaderboard"),
      apiFetch<{ achievements: AchievementItem[] }>("/api/v1/arena/achievements", {
        token: accessToken,
      }),
      accessToken
        ? apiFetch<{ predictions: PredictionItem[] }>("/api/v1/arena/predictions/me", {
            token: accessToken,
          })
        : Promise.resolve({ predictions: [] }),
    ])
      .then(([lb, ach, mine]) => {
        setLeaders(lb.leaderboard);
        setAchievements(ach.achievements);
        setMyPredictions(mine.predictions);
      })
      .finally(() => setLoading(false));
  }, [accessToken]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        <section
          className="rounded-2xl border p-6"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--gold)" }}>
                <Trophy className="h-4 w-4" /> Krikbuzz Arena • Free-to-Play
              </div>
              <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                Fan Leaderboard &amp; Achievements
              </h1>
              <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
                Predict live overs and match winners in the Match Centre to earn Fan Points, streaks, and badges.
              </p>
            </div>
            <Link
              href="/live"
              className="inline-flex items-center justify-center rounded-xl px-4 py-2.5 text-xs font-bold text-white"
              style={{ backgroundColor: "var(--accent)" }}
            >
              Predict Live Now
            </Link>
          </div>
        </section>

        {loading ? (
          <div
            className="h-64 animate-pulse rounded-2xl border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {/* Global Leaderboard */}
            <section
              className="lg:col-span-2 overflow-x-auto rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-4 text-base font-bold">Global Fan Rankings</h2>
              {leaders.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--text-muted)" }}>
                  No ranked fans yet. Join and submit a live prediction!
                </p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>
                      <th className="py-2">#</th>
                      <th className="py-2">Fan</th>
                      <th className="py-2 text-right">Points</th>
                      <th className="py-2 text-right">Streak</th>
                      <th className="py-2 text-right">Accuracy</th>
                      <th className="py-2 text-right">Badges</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leaders.map((row) => (
                      <tr key={row.id} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                        <td className="py-2.5 font-mono font-bold">{row.rank}</td>
                        <td className="py-2.5">
                          <div className="font-semibold">{row.displayName}</div>
                          <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                            @{row.username}
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-mono font-bold" style={{ color: "var(--accent)" }}>
                          {row.fanPoints}
                        </td>
                        <td className="py-2.5 text-right font-mono">
                          <span className="inline-flex items-center gap-1">
                            <Flame className="h-3.5 w-3.5" style={{ color: "var(--gold)" }} />
                            {row.predictionStreak}
                          </span>
                        </td>
                        <td className="py-2.5 text-right font-mono">{row.accuracyPct}%</td>
                        <td className="py-2.5 text-right font-mono">{row.badgesCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Achievements */}
            <section
              className="rounded-2xl border p-5 space-y-3"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="flex items-center gap-2 text-base font-bold">
                <Award className="h-4 w-4" style={{ color: "var(--gold)" }} />
                Achievements &amp; Badges
              </h2>
              {achievements.map((a) => (
                <div
                  key={a.id}
                  className="flex items-start justify-between gap-3 rounded-xl border p-3 text-xs"
                  style={{
                    borderColor: a.unlocked ? "var(--accent)" : "var(--border)",
                    backgroundColor: "var(--surface-muted)",
                  }}
                >
                  <div>
                    <div className="font-bold flex items-center gap-1.5">
                      {a.unlocked ? (
                        <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
                      ) : (
                        <Lock className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                      )}
                      {a.name}
                    </div>
                    <p className="mt-1" style={{ color: "var(--text-muted)" }}>
                      {a.description}
                    </p>
                  </div>
                  <span className="font-mono font-bold shrink-0" style={{ color: "var(--gold)" }}>
                    +{a.pointsBonus}
                  </span>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* My Prediction History */}
        {user && (
          <section
            className="rounded-2xl border p-5"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            <h2 className="mb-3 text-base font-bold">My Prediction History</h2>
            {myPredictions.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                You haven&apos;t made any predictions yet. Head to the Live Match Centre to play!
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {myPredictions.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
                    style={{ backgroundColor: "var(--surface-muted)" }}
                  >
                    <div>
                      <div className="font-bold">
                        {p.type === "MATCH_WINNER" ? "Match Winner" : `Over ${p.targetOver} (${p.type})`}
                      </div>
                      <div style={{ color: "var(--text-muted)" }}>Pick: {p.predictedValue}</div>
                    </div>
                    <div className="text-right font-mono font-bold">
                      <span
                        style={{
                          color:
                            p.status === "WON"
                              ? "var(--accent)"
                              : p.status === "LOST"
                                ? "#ef4444"
                                : "var(--gold)",
                        }}
                      >
                        {p.status}
                      </span>
                      {p.pointsAwarded > 0 && <div>+{p.pointsAwarded} pts</div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
