import type { CricketDataProvider } from "../interfaces/provider.js";
import { CricsheetProvider } from "../providers/cricsheet/CricsheetProvider.js";
import { SportmonksProvider } from "../providers/sportmonks/SportmonksProvider.js";
import { EntitySportProvider } from "../providers/entity-sport/EntitySportProvider.js";
import { checkAllProvidersHealth } from "../health/monitor.js";

export class CricketProviderRegistry {
  private readonly providers: CricketDataProvider[];

  constructor() {
    this.providers = [
      new CricsheetProvider(),
      new SportmonksProvider(),
      new EntitySportProvider(),
    ];
  }

  getAll(): CricketDataProvider[] {
    return this.providers;
  }

  getConfiguredLiveProviders(): CricketDataProvider[] {
    return this.providers.filter((p) => p.name !== "cricsheet" && p.isConfigured());
  }

  async getHealthReport() {
    return checkAllProvidersHealth(this.providers);
  }
}

export const providerRegistry = new CricketProviderRegistry();
