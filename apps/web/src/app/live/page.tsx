"use client";

import { useState, useEffect } from "react";
import { Play, Pause, SkipForward, RotateCcw, Radio, Zap, Share2, Check } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useLiveMatch } from "@/hooks/useLiveMatch";
import { apiFetch } from "@/lib/api";
import { LiveFanEngagement } from "@/components/LiveFanEngagement";

interface SimulatorStatus {
  running: boolean;
  intervalMs: number;
  sourceMatchLabel: string;
  connectedClients: number;
  progress: { currentBall: number; totalBalls: number };
}

export default function LiveMatchCentrePage() {
  const { state, wsStatus, celebration, replayedCount } = useLiveMatch();
  const [simStatus, setSimStatus] = useState<SimulatorStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [simComp, setSimComp] = useState<string>("ipl");

  const refreshSimStatus = () => {
    apiFetch<{ simulator: SimulatorStatus }>("/api/v1/simulator/status")
      .then((res) => setSimStatus(res.simulator))
      .catch(() => {});
  };

  useEffect(() => {
    refreshSimStatus();
    const id = setInterval(refreshSimStatus, 4000);
    return () => clearInterval(id);
  }, []);

  async function simAction(path: string, body?: unknown) {
    setBusy(true);
    try {
      const res = await apiFetch<{ simulator: SimulatorStatus }>(`/api/v1/simulator/${path}`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      setSimStatus(res.simulator);
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    if (!state || !inn) return;
    const text = `${state.teamA.shortName} vs ${state.teamB.shortName} (${state.format}) — ${inn.battingTeamName}: ${inn.runs}/${inn.wickets} (${inn.oversText} ov) on Krikbuzz Live!`;
    await navigator.clipboard?.writeText(`${text} ${window.location.href}`).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const inn = state?.innings[state.currentInningsIndex];
  const striker = inn && state?.strikerId ? inn.batters[state.strikerId] : undefined;
  const nonStriker = inn && state?.nonStrikerId ? inn.batters[state.nonStrikerId] : undefined;
  const bowler = inn && state?.currentBowlerId ? inn.bowlers[state.currentBowlerId] : undefined;

  const crr =
    inn && inn.legalBalls > 0
      ? ((inn.runs / inn.legalBalls) * (state?.ballsPerOver ?? 6)).toFixed(2)
      : "0.00";

  const ballsLeft =
    state && inn ? Math.max(0, state.oversLimit * state.ballsPerOver - inn.legalBalls) : 0;
  const runsNeeded =
    state && inn && inn.inningsNumber === 2 && state.targetRuns !== null
      ? Math.max(0, state.targetRuns - inn.runs)
      : null;
  const rrr =
    runsNeeded !== null && ballsLeft > 0
      ? ((runsNeeded / ballsLeft) * (state?.ballsPerOver ?? 6)).toFixed(2)
      : null;

  const boundaryRuns = inn ? inn.foursCount * 4 + inn.sixesCount * 6 : 0;
  const boundaryPct = inn && inn.runs > 0 ? Math.round((boundaryRuns / inn.runs) * 100) : 0;
  const dotBallPct = inn && inn.legalBalls > 0 ? Math.round((inn.dotBalls / inn.legalBalls) * 100) : 0;

  const maxOverRuns = inn?.overSummaries?.length
    ? Math.max(...inn.overSummaries.map((o) => o.runs), 1)
    : 1;

  // Build SVG Cumulative Run Worm coordinates
  const inn1Overs = state?.innings[0]?.overSummaries ?? [];
  const inn2Overs = state?.innings[1]?.overSummaries ?? [];
  const maxCumRuns = Math.max(
    10,
    inn1Overs[inn1Overs.length - 1]?.cumulativeRuns ?? 0,
    inn2Overs[inn2Overs.length - 1]?.cumulativeRuns ?? 0
  );
  const toWormPoints = (overs: typeof inn1Overs) =>
    overs
      .map((o) => {
        const x = (o.over / Math.max(1, state?.oversLimit ?? 20)) * 560 + 20;
        const y = 130 - (o.cumulativeRuns / maxCumRuns) * 110;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* Top Bar: WS Status + Simulator Controls */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider"
              style={{
                backgroundColor:
                  wsStatus === "connected"
                    ? "color-mix(in srgb, var(--accent) 20%, transparent)"
                    : "color-mix(in srgb, var(--gold) 20%, transparent)",
                color: wsStatus === "connected" ? "var(--accent)" : "var(--gold)",
              }}
            >
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              {wsStatus === "connected" ? "WS Live" : wsStatus}
            </span>
            {replayedCount > 0 && (
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Replayed {replayedCount} missed events
              </span>
            )}
            {simStatus?.sourceMatchLabel && (
              <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                Simulating: <strong>{simStatus.sourceMatchLabel}</strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={simComp}
              onChange={(e) => setSimComp(e.target.value)}
              aria-label="Select competition to simulate"
              className="rounded-xl border px-2.5 py-1.5 text-xs font-medium"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <option value="ipl">IPL</option>
              <option value="t20s_male">Men&apos;s T20I</option>
              <option value="bbl">Big Bash (BBL)</option>
              <option value="psl">PSL</option>
              <option value="cpl">CPL</option>
              <option value="wpl">WPL</option>
            </select>
            <button
              type="button"
              disabled={busy}
              onClick={() => simAction(simStatus?.running ? "pause" : "start")}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              {simStatus?.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {simStatus?.running ? "Pause" : "Resume"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => simAction("step")}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <SkipForward className="h-3.5 w-3.5" /> Next Ball
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => simAction("reset", { competitionKey: simComp })}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Switch Match
            </button>
            <select
              value={simStatus?.intervalMs ?? 2000}
              onChange={(e) => simAction("speed", { intervalMs: Number(e.target.value) })}
              aria-label="Simulator speed"
              className="rounded-xl border px-2.5 py-1.5 text-xs font-medium"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <option value={800}>Fast (0.8s)</option>
              <option value={2000}>Normal (2s)</option>
              <option value={4000}>Slow (4s)</option>
            </select>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              {copied ? <Check className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} /> : <Share2 className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Share"}
            </button>
          </div>
        </div>

        {!state || !inn ? (
          <div
            className="h-64 animate-pulse rounded-2xl border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          />
        ) : (
          <>
            {/* Live Scoreboard Header */}
            <section
              className="relative overflow-hidden rounded-2xl border p-6"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              {celebration && (
                <div
                  className="mb-4 flex items-center justify-center gap-2 rounded-xl py-2 text-sm font-black uppercase tracking-widest text-white transition-all"
                  style={{
                    backgroundColor:
                      celebration === "WICKET"
                        ? "#dc2626"
                        : celebration === "SIX"
                          ? "#d97706"
                          : "#059669",
                  }}
                >
                  <Zap className="h-4 w-4" />
                  {celebration === "WICKET"
                    ? "WICKET!"
                    : celebration === "SIX"
                      ? "MAXIMUM SIX!"
                      : "CRACKING FOUR!"}
                </div>
              )}

              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                    {state.format} • Innings {inn.inningsNumber} • Seq #{state.sequenceNo}
                  </div>
                  <h1 className="mt-1 text-2xl font-extrabold sm:text-3xl">
                    {state.teamA.name} vs {state.teamB.name}
                  </h1>
                  <p className="mt-1 text-sm font-medium" style={{ color: "var(--gold)" }}>
                    {state.outcomeText ??
                      (runsNeeded !== null
                        ? `${inn.battingTeamName} need ${runsNeeded} runs from ${ballsLeft} balls`
                        : `${inn.battingTeamName} batting`)}
                  </p>
                </div>

                <div className="flex items-baseline gap-4">
                  <div className="text-right">
                    <div className="text-xs font-semibold uppercase" style={{ color: "var(--text-muted)" }}>
                      {inn.battingTeamName}
                    </div>
                    <div className="font-mono text-4xl font-black tabular-nums">
                      {inn.runs}/{inn.wickets}
                    </div>
                    <div className="font-mono text-sm" style={{ color: "var(--text-muted)" }}>
                      ({inn.oversText} / {state.oversLimit} ov)
                    </div>
                  </div>

                  <div
                    className="space-y-1 border-l pl-4 text-xs font-mono"
                    style={{ borderColor: "var(--border)" }}
                  >
                    <div>CRR: <strong>{crr}</strong></div>
                    {rrr && <div>RRR: <strong>{rrr}</strong></div>}
                    {state.targetRuns && <div>Target: <strong>{state.targetRuns}</strong></div>}
                    <div>P&apos;ship: <strong>{state.partnership.runs} ({state.partnership.balls})</strong></div>
                  </div>
                </div>
              </div>

              {/* Match Analytics Telemetry Bar */}
              <div className="mt-5 grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4 text-xs" style={{ borderColor: "var(--border)" }}>
                <div className="rounded-xl px-3 py-2" style={{ backgroundColor: "var(--surface-muted)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Boundaries: </span>
                  <strong className="font-mono">{inn.foursCount}×4, {inn.sixesCount}×6</strong>
                </div>
                <div className="rounded-xl px-3 py-2" style={{ backgroundColor: "var(--surface-muted)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Boundary %: </span>
                  <strong className="font-mono">{boundaryPct}%</strong>
                </div>
                <div className="rounded-xl px-3 py-2" style={{ backgroundColor: "var(--surface-muted)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Dot Ball %: </span>
                  <strong className="font-mono">{dotBallPct}%</strong>
                </div>
                <div className="rounded-xl px-3 py-2" style={{ backgroundColor: "var(--surface-muted)" }}>
                  <span style={{ color: "var(--text-muted)" }}>Extras: </span>
                  <strong className="font-mono">{inn.extras.total}</strong>
                </div>
              </div>

              {/* Statistical Win Probability */}
              {state.winProbability && (
                <div className="mt-4 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {state.winProbability.teamAName}: {state.winProbability.teamAProb}%
                    </span>
                    <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      Statistical Estimate ({state.winProbability.model})
                    </span>
                    <span className="font-semibold">
                      {state.winProbability.teamBName}: {state.winProbability.teamBProb}%
                    </span>
                  </div>
                  <div className="flex h-2.5 overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className="transition-all duration-300"
                      style={{
                        width: `${state.winProbability.teamAProb}%`,
                        backgroundColor: "var(--accent)",
                      }}
                    />
                    <div
                      className="transition-all duration-300"
                      style={{
                        width: `${state.winProbability.teamBProb}%`,
                        backgroundColor: "var(--gold)",
                      }}
                    />
                  </div>
                </div>
              )}
            </section>

            {/* Active Batters & Bowler + Ball Timeline */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div
                className="rounded-2xl border p-5 space-y-4"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <h2 className="text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                  On The Crease
                </h2>
                <div className="space-y-2 text-sm">
                  {[
                    { b: striker, isStriker: true },
                    { b: nonStriker, isStriker: false },
                  ].map(
                    ({ b, isStriker }) =>
                      b && (
                        <div
                          key={b.playerId}
                          className="flex items-center justify-between rounded-xl px-3.5 py-2.5"
                          style={{ backgroundColor: "var(--surface-muted)" }}
                        >
                          <span className="font-semibold">
                            {b.name} {isStriker ? "*" : ""}
                          </span>
                          <span className="font-mono text-xs">
                            <strong>{b.runs}</strong> ({b.balls}) • SR {b.strikeRate}
                          </span>
                        </div>
                      )
                  )}
                </div>

                {bowler && (
                  <div className="pt-2">
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider" style={{ color: "var(--gold)" }}>
                      Current Bowler
                    </h3>
                    <div
                      className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <span className="font-semibold">{bowler.name}</span>
                      <span className="font-mono text-xs">
                        {bowler.overs}-{bowler.maidens}-{bowler.runsConceded}-
                        <strong>{bowler.wickets}</strong> (Econ {bowler.economy})
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Live Ball-by-Ball Timeline */}
              <div
                className="lg:col-span-2 rounded-2xl border p-5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wider">
                  Ball-by-Ball Timeline
                </h2>
                <div className="mb-4 flex flex-wrap gap-2">
                  {state.recentBalls.slice(0, 18).map((ball) => (
                    <span
                      key={ball.sequenceNo}
                      className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-full px-2 font-mono text-xs font-bold text-white"
                      style={{
                        backgroundColor: ball.isWicket
                          ? "#dc2626"
                          : ball.isSix
                            ? "#d97706"
                            : ball.isFour
                              ? "#059669"
                              : "#334155",
                      }}
                    >
                      {ball.label}
                    </span>
                  ))}
                </div>

                <div className="max-h-52 space-y-2 overflow-y-auto pr-1 text-xs">
                  {state.recentBalls.slice(0, 12).map((ball) => (
                    <div
                      key={ball.sequenceNo}
                      className="flex items-start justify-between gap-3 rounded-xl px-3 py-2"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <div>
                        <span className="font-mono font-bold mr-2" style={{ color: "var(--accent)" }}>
                          {ball.overNumber - 1}.{ball.ballInOver}
                        </span>
                        <span>{ball.commentaryHint}</span>
                      </div>
                      <span className="font-mono font-bold shrink-0">{ball.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Run-Rate Worm & Match Momentum Charts */}
            {(inn1Overs.length > 0 || inn.overSummaries.length > 0) && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Cumulative Score Worm */}
                <section
                  className="rounded-2xl border p-5"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold uppercase tracking-wider">
                      Run Progression Worm
                    </h2>
                    <div className="flex items-center gap-3 text-[11px]">
                      <span className="flex items-center gap-1">
                        <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: "var(--accent)" }} />
                        1st Inn
                      </span>
                      {inn2Overs.length > 0 && (
                        <span className="flex items-center gap-1">
                          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: "var(--gold)" }} />
                          2nd Inn
                        </span>
                      )}
                    </div>
                  </div>
                  <svg viewBox="0 0 600 150" className="w-full h-36">
                    <line x1="20" y1="130" x2="580" y2="130" stroke="var(--border)" strokeWidth="1" />
                    <line x1="20" y1="20" x2="20" y2="130" stroke="var(--border)" strokeWidth="1" />
                    {inn1Overs.length > 0 && (
                      <polyline
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.5"
                        points={`20,130 ${toWormPoints(inn1Overs)}`}
                      />
                    )}
                    {inn2Overs.length > 0 && (
                      <polyline
                        fill="none"
                        stroke="var(--gold)"
                        strokeWidth="2.5"
                        points={`20,130 ${toWormPoints(inn2Overs)}`}
                      />
                    )}
                  </svg>
                </section>

                {/* Over-by-Over Runs & Momentum */}
                <section
                  className="rounded-2xl border p-5"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <h2 className="mb-3 text-sm font-bold uppercase tracking-wider">
                    Over-by-Over Runs &amp; Momentum
                  </h2>
                  <div className="flex items-end gap-1.5 overflow-x-auto pb-2" style={{ minHeight: 136 }}>
                    {inn.overSummaries.map((ov) => {
                      const pct = Math.max(10, Math.round((ov.runs / maxOverRuns) * 100));
                      return (
                        <div key={ov.over} className="flex min-w-[26px] flex-1 flex-col items-center gap-1">
                          <span className="font-mono text-[10px]" style={{ color: "var(--text-muted)" }}>
                            {ov.runs}
                          </span>
                          <div className="flex h-24 w-full items-end">
                            <div
                              className="w-full rounded-t-md"
                              style={{
                                height: `${pct}%`,
                                backgroundColor:
                                  ov.wickets > 0
                                    ? "#dc2626"
                                    : ov.momentumScore > 3
                                      ? "var(--accent)"
                                      : "var(--gold)",
                              }}
                              title={`Over ${ov.over}: ${ov.runs} runs, ${ov.wickets} wkt(s), momentum ${ov.momentumScore}`}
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
              </div>
            )}

            {/* Live Fan Predictions, Polls & Chat */}
            <LiveFanEngagement match={state} />

            {/* Live Batting & Bowling Scorecards */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div
                className="overflow-x-auto rounded-2xl border p-5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <h2 className="mb-3 text-base font-bold">{inn.battingTeamName} Batting</h2>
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
                    {inn.battingOrder.map((pid) => {
                      const b = inn.batters[pid];
                      return (
                        <tr key={pid} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                          <td className="py-2 pr-2">
                            <div className="font-medium">
                              {b.name} {pid === state.strikerId && !b.isOut ? "*" : ""}
                            </div>
                            <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                              {b.isOut ? b.dismissalText ?? "out" : "not out"}
                            </div>
                          </td>
                          <td className="py-2 text-right font-mono font-bold">{b.runs}</td>
                          <td className="py-2 text-right font-mono">{b.balls}</td>
                          <td className="py-2 text-right font-mono">{b.fours}</td>
                          <td className="py-2 text-right font-mono">{b.sixes}</td>
                          <td className="py-2 text-right font-mono">{b.strikeRate}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div
                className="overflow-x-auto rounded-2xl border p-5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <h2 className="mb-3 text-base font-bold">{inn.bowlingTeamName} Bowling</h2>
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
                    {inn.bowlingOrder.map((pid) => {
                      const bw = inn.bowlers[pid];
                      return (
                        <tr key={pid} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                          <td className="py-2 pr-2 font-medium">{bw.name}</td>
                          <td className="py-2 text-right font-mono">{bw.overs}</td>
                          <td className="py-2 text-right font-mono">{bw.maidens}</td>
                          <td className="py-2 text-right font-mono">{bw.runsConceded}</td>
                          <td className="py-2 text-right font-mono font-bold">{bw.wickets}</td>
                          <td className="py-2 text-right font-mono">{bw.economy}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </main>

      <Footer />
    </div>
  );
}
