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

const SPORTMONKS_BASE_URL = "https://cricket.sportmonks.com/api/v2.0";

export class SportmonksProvider implements CricketDataProvider {
  readonly name = "sportmonks";
  private readonly token = env.SPORTMONKS_API_TOKEN?.trim() ?? "";

  isConfigured(): boolean {
    return this.token.length > 0;
  }

  private async request<T>(endpoint: string): Promise<T> {
    if (!this.isConfigured()) {
      throw new Error("SPORTMONKS_API_TOKEN is not configured");
    }
    const separator = endpoint.includes("?") ? "&" : "?";
    const url = `${SPORTMONKS_BASE_URL}${endpoint}${separator}api_token=${encodeURIComponent(this.token)}`;
    return withRetryBackoff(async () => {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Sportmonks API error: HTTP ${res.status}`);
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
        message: "Set SPORTMONKS_API_TOKEN in .env to enable live Sportmonks Cricket API sync.",
        lastCheckedAt: new Date().toISOString(),
      };
    }

    try {
      await this.request("/leagues");
      return {
        provider: this.name,
        configured: true,
        healthy: true,
        mode: "live",
        message: "Sportmonks Cricket API v2.0 reachable and authenticated",
        lastCheckedAt: new Date().toISOString(),
      };
    } catch (err) {
      return {
        provider: this.name,
        configured: true,
        healthy: false,
        mode: "live",
        message: err instanceof Error ? err.message : "Sportmonks health check failed",
        lastCheckedAt: new Date().toISOString(),
      };
    }
  }

  async getUpcomingFixtures(): Promise<NormalizedMatchSummary[]> {
    if (!this.isConfigured()) return [];
    const data = await this.request<{ data?: Array<Record<string, unknown>> }>("/fixtures?filter[status]=NS");
    return (data.data ?? []).map((f) => this.mapFixture(f));
  }

  async getLiveMatches(): Promise<NormalizedMatchSummary[]> {
    if (!this.isConfigured()) return [];
    const data = await this.request<{ data?: Array<Record<string, unknown>> }>("/livescores");
    return (data.data ?? []).map((f) => this.mapFixture(f));
  }

  async getCompletedMatches(limit = 20): Promise<NormalizedMatchSummary[]> {
    if (!this.isConfigured()) return [];
    const data = await this.request<{ data?: Array<Record<string, unknown>> }>("/fixtures?filter[status]=Finished");
    return (data.data ?? []).slice(0, limit).map((f) => this.mapFixture(f));
  }

  async getMatchDetails(sourceMatchId: string): Promise<NormalizedMatchSummary | null> {
    if (!this.isConfigured()) return null;
    const data = await this.request<{ data?: Record<string, unknown> }>(`/fixtures/${sourceMatchId}`);
    return data.data ? this.mapFixture(data.data) : null;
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

  private mapFixture(raw: Record<string, unknown>): NormalizedMatchSummary {
    const local = (raw.localteam as Record<string, unknown> | undefined) ?? {};
    const visitor = (raw.visitorteam as Record<string, unknown> | undefined) ?? {};
    return {
      sourceMatchId: `sm_${String(raw.id ?? "")}`,
      provider: this.name,
      competitionName: String((raw.league as Record<string, unknown> | undefined)?.name ?? "Unknown"),
      format: normalizeFormat(String(raw.type ?? "")),
      status: normalizeStatus(String(raw.status ?? "")),
      startDate: String(raw.starting_at ?? new Date().toISOString()),
      teamA: {
        sourceId: String(local.id ?? "teamA"),
        name: String(local.name ?? "Team A"),
        shortName: String(local.code ?? "TMA"),
      },
      teamB: {
        sourceId: String(visitor.id ?? "teamB"),
        name: String(visitor.name ?? "Team B"),
        shortName: String(visitor.code ?? "TMB"),
      },
      outcomeText: raw.note ? String(raw.note) : undefined,
      updatedAt: new Date().toISOString(),
    };
  }
}
