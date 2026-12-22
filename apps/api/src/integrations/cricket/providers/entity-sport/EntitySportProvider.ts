import { env } from "../../../../config/env.js";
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
import { normalizeFormat, normalizeStatus } from "../../normalizers/index.js";
import { withRetryBackoff } from "../../sync/freshness.js";

const ENTITY_SPORT_BASE_URL = "https://rest.entitysport.com/v2";

export class EntitySportProvider implements CricketDataProvider {
  readonly name = "entity-sport";
  private readonly token = env.ENTITY_SPORT_TOKEN?.trim() ?? "";

  isConfigured(): boolean {
    return this.token.length > 0;
  }

  private async request<T>(endpoint: string): Promise<T> {
    if (!this.isConfigured()) {
      throw new Error("ENTITY_SPORT_TOKEN is not configured");
    }
    const separator = endpoint.includes("?") ? "&" : "?";
    const url = `${ENTITY_SPORT_BASE_URL}${endpoint}${separator}token=${encodeURIComponent(this.token)}`;
    return withRetryBackoff(async () => {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Entity Sport API error: HTTP ${res.status}`);
      }
      return (await res.json()) as T;
    });
  }

  async getHealth(): Promise<ProviderHealthStatus> {
    if (!this.isConfigured()) {
      return {
        provider: this.name,
        configured: false,
        healthy: false,
        mode: "unconfigured",
        message: "Set ENTITY_SPORT_TOKEN in .env to enable Entity Sport live cricket sync.",
        lastCheckedAt: new Date().toISOString(),
      };
    }

    try {
      await this.request("/matches/?status=3&per_page=1");
      return {
        provider: this.name,
        configured: true,
        healthy: true,
        mode: "live",
        message: "Entity Sport Cricket API v2 reachable and authenticated",
        lastCheckedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        provider: this.name,
        configured: true,
        healthy: false,
        mode: "live",
        message: err instanceof Error ? err.message : "Entity Sport health check failed",
        lastCheckedAt: new Date().toISOString(),
      };
    }
  }

  async getUpcomingFixtures(): Promise<NormalizedMatchSummary[]> {
    if (!this.isConfigured()) return [];
    const res = await this.request<{ response?: { items?: Array<Record<string, unknown>> } }>("/matches/?status=1");
    return (res.response?.items ?? []).map((m) => this.mapMatch(m));
  }

  async getLiveMatches(): Promise<NormalizedMatchSummary[]> {
    if (!this.isConfigured()) return [];
    const res = await this.request<{ response?: { items?: Array<Record<string, unknown>> } }>("/matches/?status=3");
    return (res.response?.items ?? []).map((m) => this.mapMatch(m));
  }

  async getCompletedMatches(limit = 20): Promise<NormalizedMatchSummary[]> {
    if (!this.isConfigured()) return [];
    const res = await this.request<{ response?: { items?: Array<Record<string, unknown>> } }>(
      `/matches/?status=2&per_page=${limit}`
    );
    return (res.response?.items ?? []).map((m) => this.mapMatch(m));
  }

  async getMatchDetails(sourceMatchId: string): Promise<NormalizedMatchSummary | null> {
    if (!this.isConfigured()) return null;
    const res = await this.request<{ response?: Record<string, unknown> }>(`/matches/${sourceMatchId}/info`);
    return res.response ? this.mapMatch(res.response) : null;
  }

  async getScorecard(): Promise<NormalizedScorecard | null> {
    return null;
  }

  async getBallByBallEvents(): Promise<NormalizedBallEvent[]> {
    return [];
  }

  async getTeams(): Promise<NormalizedTeam[]> {
    return [];
  }

  async getPlayers(): Promise<NormalizedPlayer[]> {
    return [];
  }

  async getCompetitions(): Promise<NormalizedCompetition[]> {
    return [];
  }

  async getVenues(): Promise<NormalizedVenue[]> {
    return [];
  }

  private mapMatch(raw: Record<string, unknown>): NormalizedMatchSummary {
    const teamA = (raw.teama as Record<string, unknown> | undefined) ?? {};
    const teamB = (raw.teamb as Record<string, unknown> | undefined) ?? {};
    const comp = (raw.competition as Record<string, unknown> | undefined) ?? {};
    return {
      sourceMatchId: `es_${String(raw.match_id ?? "")}`,
      provider: this.name,
      competitionName: String(comp.title ?? "Unknown"),
      format: normalizeFormat(String(raw.format_str ?? "")),
      status: normalizeStatus(String(raw.status_str ?? "")),
      startDate: String(raw.date_start_ist ?? new Date().toISOString()),
      teamA: {
        sourceId: String(teamA.team_id ?? "teamA"),
        name: String(teamA.name ?? "Team A"),
        shortName: String(teamA.short_name ?? "TMA"),
      },
      teamB: {
        sourceId: String(teamB.team_id ?? "teamB"),
        name: String(teamB.name ?? "Team B"),
        shortName: String(teamB.short_name ?? "TMB"),
      },
      outcomeText: raw.result ? String(raw.result) : undefined,
      updatedAt: new Date().toISOString(),
    };
  }
}
