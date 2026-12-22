import { prisma } from "@krikbuzz/db";
import type {
  CricketDataProvider,
  NormalizedBallEvent,
  NormalizedCompetition,
  NormalizedMatchSummary,
  NormalizedPlayer,
  NormalizedScorecard,
  NormalizedTeam,
  NormalizedVenue,
  ProviderHealthStatus,
} from "../../interfaces/provider.js";

export class CricsheetProvider implements CricketDataProvider {
  readonly name = "cricsheet";

  isConfigured(): boolean {
    return true;
  }

  async getHealth(): Promise<ProviderHealthStatus> {
    try {
      const count = await prisma.match.count({ where: { isDemo: false } });
      return {
        provider: this.name,
        configured: true,
        healthy: true,
        mode: "historical",
        message: `Connected to PostgreSQL Cricsheet store (${count} historical matches)`,
        lastCheckedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        provider: this.name,
        configured: true,
        healthy: false,
        mode: "historical",
        message: err instanceof Error ? err.message : "Database error",
        lastCheckedAt: new Date().toISOString(),
      };
    }
  }

  async getUpcomingFixtures(): Promise<NormalizedMatchSummary[]> {
    return [];
  }

  async getLiveMatches(): Promise<NormalizedMatchSummary[]> {
    return [];
  }

  async getCompletedMatches(limit = 20): Promise<NormalizedMatchSummary[]> {
    const rows = await prisma.match.findMany({
      where: { isDemo: false, status: "COMPLETED" },
      orderBy: { startDate: "desc" },
      take: limit,
      include: { competition: true, teamA: true, teamB: true, venue: true },
    });

    return rows.map((m) => ({
      sourceMatchId: m.sourceMatchId,
      provider: this.name,
      competitionName: m.competition.name,
      format: m.format,
      status: m.status,
      startDate: m.startDate.toISOString(),
      teamA: { sourceId: m.teamA.id, name: m.teamA.name, shortName: m.teamA.shortName },
      teamB: { sourceId: m.teamB.id, name: m.teamB.name, shortName: m.teamB.shortName },
      venue: m.venue ? { sourceId: m.venue.id, name: m.venue.name, city: m.venue.city ?? undefined } : undefined,
      outcomeText: m.outcomeText ?? undefined,
      updatedAt: m.updatedAt.toISOString(),
    }));
  }

  async getMatchDetails(sourceMatchId: string): Promise<NormalizedMatchSummary | null> {
    const m = await prisma.match.findUnique({
      where: { sourceMatchId },
      include: { competition: true, teamA: true, teamB: true, venue: true },
    });
    if (!m) return null;
    return {
      sourceMatchId: m.sourceMatchId,
      provider: this.name,
      competitionName: m.competition.name,
      format: m.format,
      status: m.status,
      startDate: m.startDate.toISOString(),
      teamA: { sourceId: m.teamA.id, name: m.teamA.name, shortName: m.teamA.shortName },
      teamB: { sourceId: m.teamB.id, name: m.teamB.name, shortName: m.teamB.shortName },
      venue: m.venue ? { sourceId: m.venue.id, name: m.venue.name, city: m.venue.city ?? undefined } : undefined,
      outcomeText: m.outcomeText ?? undefined,
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  async getScorecard(sourceMatchId: string): Promise<NormalizedScorecard | null> {
    const m = await prisma.match.findUnique({
      where: { sourceMatchId },
      include: { innings: { orderBy: { inningsNumber: "asc" }, include: { battingTeam: true } } },
    });
    if (!m) return null;
    return {
      sourceMatchId: m.sourceMatchId,
      provider: this.name,
      innings: m.innings.map((i) => ({
        inningsNumber: i.inningsNumber,
        battingTeamName: i.battingTeam.name,
        totalRuns: i.totalRuns,
        totalWickets: i.totalWickets,
        totalOvers: i.totalOvers,
      })),
      updatedAt: m.updatedAt.toISOString(),
    };
  }

  async getBallByBallEvents(sourceMatchId: string): Promise<NormalizedBallEvent[]> {
    const m = await prisma.match.findUnique({
      where: { sourceMatchId },
      include: {
        innings: {
          orderBy: { inningsNumber: "asc" },
          include: {
            deliveries: {
              orderBy: { sequenceNo: "asc" },
              include: { batter: true, bowler: true },
            },
          },
        },
      },
    });
    if (!m) return [];
    const events: NormalizedBallEvent[] = [];
    for (const inn of m.innings) {
      for (const d of inn.deliveries) {
        events.push({
          sourceMatchId,
          inningsNumber: inn.inningsNumber,
          overNumber: d.overNumber,
          ballInOver: d.ballInOver,
          batterName: d.batter.name,
          bowlerName: d.bowler.name,
          runs: d.totalRuns,
          isWicket: d.isWicket,
          timestamp: m.startDate.toISOString(),
        });
      }
    }
    return events;
  }

  async getTeams(): Promise<NormalizedTeam[]> {
    const teams = await prisma.team.findMany({ take: 100 });
    return teams.map((t) => ({ sourceId: t.id, name: t.name, shortName: t.shortName }));
  }

  async getPlayers(query?: string): Promise<NormalizedPlayer[]> {
    const players = await prisma.player.findMany({
      where: query ? { name: { contains: query, mode: "insensitive" } } : undefined,
      take: 50,
    });
    return players.map((p) => ({ sourceId: p.id, name: p.name }));
  }

  async getCompetitions(): Promise<NormalizedCompetition[]> {
    const comps = await prisma.competition.findMany();
    return comps.map((c) => ({
      sourceId: c.id,
      key: c.key,
      name: c.name,
      shortName: c.shortName,
      format: c.format,
    }));
  }

  async getVenues(): Promise<NormalizedVenue[]> {
    const venues = await prisma.venue.findMany({ take: 100 });
    return venues.map((v) => ({ sourceId: v.id, name: v.name, city: v.city ?? undefined }));
  }
}
