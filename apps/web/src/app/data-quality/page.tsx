"use client";

import { useEffect, useState } from "react";
import { Database, CheckCircle2, AlertTriangle, ShieldCheck } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";

interface DatasetQualityResponse {
  totals: {
    competitions: number;
    matches: number;
    teams: number;
    players: number;
    deliveries: number;
  };
  dataQuality: {
    validMatches: number;
    missingVenues: number;
    incompleteInnings: number;
    duplicateRecordsSkipped: number;
    invalidRecordsSkipped: number;
  };
  competitions: Array<{
    id: string;
    key: string;
    name: string;
    shortName: string;
    format: string;
    matches: number;
  }>;
  imports: Array<{
    id: string;
    competitionKey: string;
    status: string;
    totalFiles: number;
    importedMatches: number;
    duplicateMatches: number;
    invalidMatches: number;
    startedAt: string;
  }>;
  attribution: {
    sourceName: string;
    sourceUrl: string;
    licenseName: string;
    licenseUrl: string;
    attributionText: string;
  };
}

interface ProviderHealth {
  provider: string;
  configured: boolean;
  healthy: boolean;
  mode: string;
  message: string;
}

export default function DataQualityPage() {
  const [data, setData] = useState<DatasetQualityResponse | null>(null);
  const [providers, setProviders] = useState<ProviderHealth[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<DatasetQualityResponse>("/api/v1/dataset/quality"),
      apiFetch<{ providers: ProviderHealth[] }>("/api/v1/providers/health"),
    ])
      .then(([dq, pr]) => {
        setData(dq);
        setProviders(pr.providers);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold">Dataset Quality &amp; Provenance</h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            Live audit of Cricsheet historical ingestion, schema validation, and licensing attribution.
          </p>
        </div>

        {loading || !data ? (
          <div
            className="h-64 animate-pulse rounded-2xl border"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              {[
                { label: "Competitions", val: data.totals.competitions },
                { label: "Valid Matches", val: data.dataQuality.validMatches },
                { label: "Teams", val: data.totals.teams },
                { label: "Players", val: data.totals.players },
                { label: "Deliveries", val: data.totals.deliveries.toLocaleString() },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl border p-4"
                  style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
                >
                  <div className="text-xs" style={{ color: "var(--text-muted)" }}>
                    {item.label}
                  </div>
                  <div className="mt-1 text-2xl font-bold tabular-nums">{item.val}</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section
                className="rounded-2xl border p-5"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <Database className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  Competitions Coverage
                </h2>
                <div className="mt-4 space-y-2">
                  {data.competitions.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl px-3.5 py-2 text-sm"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <span>
                        <span className="font-semibold">{c.name}</span>{" "}
                        <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                          ({c.format})
                        </span>
                      </span>
                      <span className="font-mono font-bold">{c.matches} matches</span>
                    </div>
                  ))}
                </div>
              </section>

              <section
                className="rounded-2xl border p-5 space-y-4"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <h2 className="flex items-center gap-2 text-base font-bold">
                  <AlertTriangle className="h-4 w-4" style={{ color: "var(--gold)" }} />
                  Data Quality &amp; Integrity Checks
                </h2>
                <div className="space-y-2 text-sm">
                  {[
                    { label: "Missing Venues", val: data.dataQuality.missingVenues },
                    { label: "Incomplete Innings", val: data.dataQuality.incompleteInnings },
                    { label: "Duplicate Records Skipped", val: data.dataQuality.duplicateRecordsSkipped },
                    { label: "Invalid Records Rejected", val: data.dataQuality.invalidRecordsSkipped },
                  ].map((q) => (
                    <div
                      key={q.label}
                      className="flex justify-between rounded-xl px-3.5 py-2"
                      style={{ backgroundColor: "var(--surface-muted)" }}
                    >
                      <span>{q.label}</span>
                      <span className="font-mono font-bold">{q.val}</span>
                    </div>
                  ))}
                </div>

                <div
                  className="rounded-xl border p-4 text-xs"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
                >
                  <div className="flex items-center gap-1.5 font-bold" style={{ color: "var(--accent)" }}>
                    <ShieldCheck className="h-4 w-4" />
                    {data.attribution.licenseName}
                  </div>
                  <p className="mt-1.5" style={{ color: "var(--text-muted)" }}>
                    {data.attribution.attributionText}
                  </p>
                </div>
              </section>
            </div>

            <section
              className="rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
                <ShieldCheck className="h-4 w-4" style={{ color: "var(--accent)" }} />
                Cricket Data Providers Health
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {providers.map((p) => (
                  <div
                    key={p.provider}
                    className="rounded-xl border p-3.5 text-xs"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
                  >
                    <div className="flex items-center justify-between font-bold uppercase">
                      <span>{p.provider}</span>
                      <span
                        style={{
                          color: p.healthy ? "var(--accent)" : "var(--gold)",
                        }}
                      >
                        {p.mode}
                      </span>
                    </div>
                    <p className="mt-1.5" style={{ color: "var(--text-muted)" }}>
                      {p.message}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section
              className="overflow-x-auto rounded-2xl border p-5"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <h2 className="mb-3 flex items-center gap-2 text-base font-bold">
                <CheckCircle2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
                Recent Import Jobs
              </h2>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b uppercase" style={{ borderColor: "var(--border)", color: "var(--text-muted)" }}>
                    <th className="py-2">Competition</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Imported</th>
                    <th className="py-2 text-right">Duplicates</th>
                    <th className="py-2 text-right">Invalid</th>
                    <th className="py-2 text-right">Started</th>
                  </tr>
                </thead>
                <tbody>
                  {data.imports.map((imp) => (
                    <tr key={imp.id} className="border-b last:border-0" style={{ borderColor: "var(--border)" }}>
                      <td className="py-2 font-semibold">{imp.competitionKey}</td>
                      <td className="py-2">{imp.status}</td>
                      <td className="py-2 text-right font-mono">{imp.importedMatches}</td>
                      <td className="py-2 text-right font-mono">{imp.duplicateMatches}</td>
                      <td className="py-2 text-right font-mono">{imp.invalidMatches}</td>
                      <td className="py-2 text-right" style={{ color: "var(--text-muted)" }}>
                        {new Date(imp.startedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
