import type { CricketDataProvider, ProviderHealthStatus } from "../interfaces/provider.js";

export async function checkAllProvidersHealth(
  providers: CricketDataProvider[]
): Promise<ProviderHealthStatus[]> {
  return Promise.all(providers.map((p) => p.getHealth()));
}
