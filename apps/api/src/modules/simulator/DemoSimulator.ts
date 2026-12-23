import { prisma } from "@krikbuzz/db";
import { logger } from "../../config/logger.js";
import { realtimeHub } from "../../ws/hub.js";
import {
  applyBallEvent,
  calculateWinProbability,
  createInitialInnings,
} from "../scoring/engine.js";
import type { BallInput, ScoringMatchState } from "../scoring/types.js";
import {
  settleMatchWinnerPredictions,
  settleOverPredictions,
} from "../arena/arenaService.js";

interface QueuedDelivery {
  inningsNumber: number;
  ball: BallInput;
}

export class DemoSimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private intervalMs = 2000;
  private demoMatchId: string | null = null;
  private sourceMatchLabel = "";
  private state: ScoringMatchState | null = null;
  private queue: QueuedDelivery[] = [];
  private queueIndex = 0;
  private sourceMatchCursor = 0;

  async initialize(): Promise<void> {
    await this.loadNextDemoMatch();
  }

  private async loadNextDemoMatch(competitionKey?: string): Promise<void> {
    const candidates = await prisma.match.findMany({
      where: {
        isDemo: false,
        format: "T20",
        isComplete: true,
        ...(competitionKey ? { competition: { key: competitionKey } } : {}),
      },
      orderBy: { startDate: "desc" },
      take: 15,
      include: {
        competition: true,
        venue: true,
        teamA: true,
        teamB: true,
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            deliveries: {
              orderBy: { sequenceNo: "asc" },
              include: {
                batter: true,
                bowler: true,
                nonStriker: true,
                wickets: { include: { playerOut: true } },
              },
            },
          },
        },
      },
    });

    const source = candidates[this.sourceMatchCursor % Math.max(1, candidates.length)];
    if (!source || source.innings.length === 0) {
      logger.warn("No T20 historical matches available for DemoSimulator");
      return;
    }
    this.sourceMatchCursor++;
    this.sourceMatchLabel = `${source.teamA.name} vs ${source.teamB.name} (${source.competition.shortName})`;

    const demoMatch = await prisma.match.upsert({
      where: { sourceMatchId: "demo-live-match" },
      update: {
        competitionId: source.competitionId,
        venueId: source.venueId,
        teamAId: source.teamAId,
        teamBId: source.teamBId,
        winnerTeamId: null,
        format: "T20",
        status: "LIVE",
        startDate: new Date(),
        oversLimit: source.oversLimit ?? 20,
        ballsPerOver: source.ballsPerOver,
        outcomeText: "Live Demo Match in progress",
        isDemo: true,
      },
      create: {
        sourceMatchId: "demo-live-match",
        competitionId: source.competitionId,
        venueId: source.venueId,
        teamAId: source.teamAId,
        teamBId: source.teamBId,
        format: "T20",
        status: "LIVE",
        startDate: new Date(),
        oversLimit: source.oversLimit ?? 20,
        ballsPerOver: source.ballsPerOver,
        outcomeText: "Live Demo Match in progress",
        isDemo: true,
      },
    });

    this.demoMatchId = demoMatch.id;
    realtimeHub.clearMatch(demoMatch.id);

    const firstInnSource = source.innings[0];
    const battingTeam =
      firstInnSource.battingTeamId === source.teamAId ? source.teamA : source.teamB;
    const bowlingTeam =
      battingTeam.id === source.teamAId ? source.teamB : source.teamA;

    const initialInnings = createInitialInnings(1, battingTeam, bowlingTeam);
    const firstDel = firstInnSource.deliveries[0];

    const initialState: ScoringMatchState = {
      matchId: demoMatch.id,
      format: "T20",
      oversLimit: source.oversLimit ?? 20,
      ballsPerOver: source.ballsPerOver,
      status: "LIVE",
      teamA: { id: source.teamA.id, name: source.teamA.name, shortName: source.teamA.shortName },
      teamB: { id: source.teamB.id, name: source.teamB.name, shortName: source.teamB.shortName },
      currentInningsIndex: 0,
      innings: [initialInnings],
      strikerId: firstDel?.batterId ?? "",
      nonStrikerId: firstDel?.nonStrikerId ?? "",
      currentBowlerId: firstDel?.bowlerId ?? "",
      partnership: { runs: 0, balls: 0 },
      targetRuns: null,
      sequenceNo: 0,
      recentBalls: [],
      outcomeText: "Live Demo Match in progress",
      winnerTeamId: null,
      winProbability: null,
      updatedAt: new Date().toISOString(),
    };
    initialState.winProbability = calculateWinProbability(initialState);

    this.state = initialState;
    realtimeHub.setSnapshot(demoMatch.id, initialState);

    this.queue = [];
    for (const inn of source.innings.slice(0, 2)) {
      for (const d of inn.deliveries) {
        const wkt = d.wickets[0];
        this.queue.push({
          inningsNumber: inn.inningsNumber,
          ball: {
            batterId: d.batterId,
            batterName: d.batter.name,
            nonStrikerId: d.nonStrikerId,
            nonStrikerName: d.nonStriker.name,
            bowlerId: d.bowlerId,
            bowlerName: d.bowler.name,
            batterRuns: d.batterRuns,
            wides: d.wides,
            noballs: d.noballs,
            byes: d.byes,
            legbyes: d.legbyes,
            penalty: d.penalty,
            wicket: wkt
              ? {
                  playerOutId: wkt.playerOutId,
                  playerOutName: wkt.playerOut.name,
                  kind: wkt.kind,
                  fielderName: wkt.fielderName ?? undefined,
                }
              : undefined,
          },
        });
      }
    }
    this.queueIndex = 0;

    // Fast-forward first 6 balls so the live scoreboard immediately has rich initial context
    for (let i = 0; i < 6 && this.queueIndex < this.queue.length; i++) {
      await this.stepOnce(false);
    }

    await this.syncDemoInningsToDb();
    logger.info({ matchId: demoMatch.id, source: this.sourceMatchLabel }, "DemoSimulator initialized");
  }

  private async syncDemoInningsToDb(): Promise<void> {
    if (!this.demoMatchId || !this.state) return;
    try {
      for (const inn of this.state.innings) {
        await prisma.innings.upsert({
          where: {
            matchId_inningsNumber: {
              matchId: this.demoMatchId,
              inningsNumber: inn.inningsNumber,
            },
          },
          update: {
            battingTeamId: inn.battingTeamId,
            totalRuns: inn.runs,
            totalWickets: inn.wickets,
            totalOvers: Number(inn.oversText),
            extrasTotal: inn.extras.total,
          },
          create: {
            matchId: this.demoMatchId,
            inningsNumber: inn.inningsNumber,
            battingTeamId: inn.battingTeamId,
            totalRuns: inn.runs,
            totalWickets: inn.wickets,
            totalOvers: Number(inn.oversText),
            extrasTotal: inn.extras.total,
          },
        });
      }
    } catch (err) {
      logger.warn({ err }, "Failed to sync demo innings to DB");
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.scheduleTick();
  }

  pause(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setSpeed(ms: number): void {
    this.intervalMs = Math.max(400, Math.min(10000, ms));
    if (this.running) {
      if (this.timer) clearTimeout(this.timer);
      this.scheduleTick();
    }
  }

  async reset(competitionKey?: string): Promise<void> {
    const wasRunning = this.running;
    this.pause();
    await this.loadNextDemoMatch(competitionKey);
    if (this.demoMatchId && this.state) {
      realtimeHub.publish(this.demoMatchId, {
        type: "SIMULATOR_RESET",
        matchId: this.demoMatchId,
        sequenceNo: this.state.sequenceNo,
        timestamp: new Date().toISOString(),
        payload: { state: this.state },
      });
    }
    if (wasRunning) this.start();
  }

  private scheduleTick(): void {
    if (!this.running) return;
    this.timer = setTimeout(async () => {
      try {
        await this.stepOnce(true);
      } catch (err) {
        logger.error({ err }, "DemoSimulator tick error");
      }
      if (this.running) {
        this.scheduleTick();
      }
    }, this.intervalMs);
  }

  async stepOnce(broadcast = true): Promise<ScoringMatchState | null> {
    if (!this.state || !this.demoMatchId) return null;

    if (this.queueIndex >= this.queue.length || this.state.status === "COMPLETED") {
      await this.loadNextDemoMatch();
      return this.state;
    }

    const next = this.queue[this.queueIndex];
    // Handle innings transition if historical data had fewer than 20 overs in innings 1
    if (next.inningsNumber === 2 && this.state.currentInningsIndex === 0) {
      const firstInn = this.state.innings[0];
      const secondInn = createInitialInnings(
        2,
        { id: firstInn.bowlingTeamId, name: firstInn.bowlingTeamName },
        { id: firstInn.battingTeamId, name: firstInn.battingTeamName }
      );
      this.state.targetRuns = firstInn.runs + 1;
      this.state.innings = [firstInn, secondInn];
      this.state.currentInningsIndex = 1;
      this.state.partnership = { runs: 0, balls: 0 };
      this.state.status = "LIVE";
    }

    const result = applyBallEvent(this.state, next.ball);
    this.state = result.state;
    this.queueIndex++;

    realtimeHub.setSnapshot(this.demoMatchId, this.state);

    if (broadcast) {
      realtimeHub.publish(this.demoMatchId, {
        type: result.matchCompleted
          ? "MATCH_COMPLETE"
          : result.inningsCompleted
            ? "INNINGS_BREAK"
            : "BALL_EVENT",
        matchId: this.demoMatchId,
        sequenceNo: this.state.sequenceNo,
        timestamp: new Date().toISOString(),
        payload: {
          state: this.state,
          timelineItem: result.timelineItem,
          overCompleted: result.overCompleted,
          inningsCompleted: result.inningsCompleted,
          matchCompleted: result.matchCompleted,
        },
      });
    }

    if (this.state.sequenceNo % 6 === 0 || result.matchCompleted) {
      await this.syncDemoInningsToDb();
    }

    if (result.overCompleted) {
      const activeInn = this.state.innings[this.state.currentInningsIndex];
      const latestOver = activeInn?.overSummaries[activeInn.overSummaries.length - 1];
      if (latestOver) {
        await settleOverPredictions(
          this.demoMatchId,
          latestOver.over,
          latestOver.runs,
          latestOver.wickets
        ).catch((err) => logger.warn({ err }, "Over prediction settlement failed"));
      }
    }

    if (result.matchCompleted) {
      await settleMatchWinnerPredictions(this.demoMatchId, this.state.winnerTeamId).catch((err) =>
        logger.warn({ err }, "Match winner prediction settlement failed")
      );
    }

    return this.state;
  }

  getLiveState(): ScoringMatchState | null {
    return this.state;
  }

  getDemoMatchId(): string | null {
    return this.demoMatchId;
  }

  getStatus() {
    return {
      running: this.running,
      intervalMs: this.intervalMs,
      demoMatchId: this.demoMatchId,
      sourceMatchLabel: this.sourceMatchLabel,
      sequenceNo: this.state?.sequenceNo ?? 0,
      matchStatus: this.state?.status ?? null,
      connectedClients: realtimeHub.getConnectedClientCount(),
      progress: {
        currentBall: this.queueIndex,
        totalBalls: this.queue.length,
      },
    };
  }
}

export const demoSimulator = new DemoSimulator();
