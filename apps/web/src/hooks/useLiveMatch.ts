"use client";

import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/api";

export const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:4000/ws";

export interface LiveBatter {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText?: string;
}

export interface LiveBowler {
  playerId: string;
  name: string;
  ballsBowled: number;
  overs: string;
  maidens: number;
  runsConceded: number;
  wickets: number;
  economy: number;
}

export interface BallTimelineItem {
  sequenceNo: number;
  inningsNumber: number;
  overNumber: number;
  ballInOver: number;
  label: string;
  batterName: string;
  bowlerName: string;
  totalRuns: number;
  batterRuns: number;
  isFour: boolean;
  isSix: boolean;
  isWicket: boolean;
  isExtra: boolean;
  commentaryHint: string;
}

export interface LiveMatchState {
  matchId: string;
  format: "T20" | "ODI" | "TEST";
  oversLimit: number;
  ballsPerOver: number;
  status: "LIVE" | "INNINGS_BREAK" | "COMPLETED";
  teamA: { id: string; name: string; shortName: string };
  teamB: { id: string; name: string; shortName: string };
  currentInningsIndex: 0 | 1;
  innings: Array<{
    inningsNumber: 1 | 2;
    battingTeamId: string;
    battingTeamName: string;
    bowlingTeamId: string;
    bowlingTeamName: string;
    runs: number;
    wickets: number;
    legalBalls: number;
    oversText: string;
    dotBalls: number;
    foursCount: number;
    sixesCount: number;
    extras: { total: number; wides: number; noballs: number; byes: number; legbyes: number };
    batters: Record<string, LiveBatter>;
    battingOrder: string[];
    bowlers: Record<string, LiveBowler>;
    bowlingOrder: string[];
    fallOfWickets: Array<{
      wicketNo: number;
      teamScore: number;
      overText: string;
      playerOutName: string;
      kind: string;
    }>;
    overSummaries: Array<{
      over: number;
      runs: number;
      wickets: number;
      cumulativeRuns: number;
      runRate: number;
      momentumScore: number;
    }>;
  }>;
  strikerId: string;
  nonStrikerId: string;
  currentBowlerId: string;
  partnership: { runs: number; balls: number };
  targetRuns: number | null;
  sequenceNo: number;
  recentBalls: BallTimelineItem[];
  outcomeText: string | null;
  winProbability: {
    teamAName: string;
    teamAProb: number;
    teamBName: string;
    teamBProb: number;
    model: string;
    isEstimate: true;
    note: string;
  } | null;
  updatedAt: string;
}

export function useLiveMatch(initialMatchId?: string) {
  const [state, setState] = useState<LiveMatchState | null>(null);
  const [matchId, setMatchId] = useState<string | null>(initialMatchId ?? null);
  const [wsStatus, setWsStatus] = useState<"connecting" | "connected" | "reconnecting">("connecting");
  const [celebration, setCelebration] = useState<"FOUR" | "SIX" | "WICKET" | null>(null);
  const [replayedCount, setReplayedCount] = useState<number>(0);

  const lastSeqRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (initialMatchId) {
      setMatchId(initialMatchId);
      return;
    }
    apiFetch<{ matches: LiveMatchState[] }>("/api/v1/live/matches")
      .then((res) => {
        if (res.matches[0]) {
          setState(res.matches[0]);
          setMatchId(res.matches[0].matchId);
          lastSeqRef.current = res.matches[0].sequenceNo;
        }
      })
      .catch(() => {});
  }, [initialMatchId]);

  useEffect(() => {
    if (!matchId) return;
    let closed = false;
    let ws: WebSocket | null = null;
    let retryMs = 1000;

    function connect() {
      if (closed) return;
      setWsStatus((prev) => (prev === "connected" ? "reconnecting" : "connecting"));
      ws = new WebSocket(WS_URL);

      ws.onopen = () => {
        retryMs = 1000;
        setWsStatus("connected");
        ws?.send(
          JSON.stringify({
            type: "SUBSCRIBE",
            matchId,
            lastSequenceNo: lastSeqRef.current,
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as {
            type: string;
            snapshot?: LiveMatchState | null;
            replayedCount?: number;
            payload?: {
              state?: LiveMatchState;
              timelineItem?: BallTimelineItem;
            };
          };

          if (msg.type === "SUBSCRIBED" && msg.snapshot) {
            setState(msg.snapshot);
            lastSeqRef.current = msg.snapshot.sequenceNo;
          } else if (msg.type === "REPLAY_COMPLETE" && typeof msg.replayedCount === "number") {
            setReplayedCount(msg.replayedCount);
          } else if (
            (msg.type === "BALL_EVENT" ||
              msg.type === "INNINGS_BREAK" ||
              msg.type === "MATCH_COMPLETE" ||
              msg.type === "SIMULATOR_RESET") &&
            msg.payload?.state
          ) {
            setState(msg.payload.state);
            lastSeqRef.current = msg.payload.state.sequenceNo;

            const item = msg.payload.timelineItem;
            if (item) {
              if (item.isWicket) setCelebration("WICKET");
              else if (item.isSix) setCelebration("SIX");
              else if (item.isFour) setCelebration("FOUR");
              else setCelebration(null);

              if (item.isWicket || item.isSix || item.isFour) {
                setTimeout(() => setCelebration(null), 1800);
              }
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (closed) return;
        setWsStatus("reconnecting");
        timerRef.current = setTimeout(() => {
          retryMs = Math.min(8000, retryMs * 1.5);
          connect();
        }, retryMs);
      };
    }

    connect();

    return () => {
      closed = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      ws?.close();
    };
  }, [matchId]);

  return { state, wsStatus, celebration, replayedCount };
}
