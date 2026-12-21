"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Sparkles } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";

interface TeamOption {
  id: string;
  name: string;
  shortName: string;
}

interface CompOption {
  id: string;
  name: string;
  shortName: string;
  format: string;
}

export default function OnboardingPage() {
  const router = useRouter();
  const { user, accessToken, loading: authLoading } = useAuth();
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [competitions, setCompetitions] = useState<CompOption[]>([]);
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [selectedComps, setSelectedComps] = useState<string[]>([]);
  const [notifyLiveScores, setNotifyLiveScores] = useState(true);
  const [notifyWickets, setNotifyWickets] = useState(true);
  const [notifyPredictions, setNotifyPredictions] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ teams: TeamOption[] }>("/api/v1/teams"),
      apiFetch<{ competitions: CompOption[] }>("/api/v1/competitions"),
    ])
      .then(([tRes, cRes]) => {
        setTeams(tRes.teams);
        setCompetitions(cRes.competitions);
      })
      .catch(() => {});

    if (accessToken) {
      apiFetch<{
        preferences: {
          favoriteTeamIds: string[];
          favoriteCompetitionIds: string[];
          notifyLiveScores: boolean;
          notifyWickets: boolean;
          notifyPredictions: boolean;
        };
      }>("/api/v1/preferences", { token: accessToken })
        .then((res) => {
          setSelectedTeams(res.preferences.favoriteTeamIds ?? []);
          setSelectedComps(res.preferences.favoriteCompetitionIds ?? []);
          setNotifyLiveScores(res.preferences.notifyLiveScores);
          setNotifyWickets(res.preferences.notifyWickets);
          setNotifyPredictions(res.preferences.notifyPredictions);
        })
        .catch(() => {});
    }
  }, [accessToken]);

  function toggle(list: string[], setList: (v: string[]) => void, id: string) {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  async function handleSave() {
    if (!accessToken) return;
    setSaving(true);
    setSavedMsg(null);
    try {
      await apiFetch("/api/v1/preferences", {
        method: "PUT",
        token: accessToken,
        body: JSON.stringify({
          favoriteTeamIds: selectedTeams,
          favoriteCompetitionIds: selectedComps,
          notifyLiveScores,
          notifyWickets,
          notifyPredictions,
          onboardingCompleted: true,
        }),
      });
      setSavedMsg("Preferences saved! Redirecting to your personalized dashboard...");
      setTimeout(() => router.push("/"), 900);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <div
          className="rounded-2xl border p-6 sm:p-8"
          style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
            <Sparkles className="h-4 w-4" /> Personalize Krikbuzz Live
          </div>
          <h1 className="mt-2 text-2xl font-extrabold">Customize Your Cricket Feed</h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-muted)" }}>
            Pick your favorite competitions, teams, and alert preferences.
          </p>

          <section className="mt-6">
            <h2 className="text-sm font-bold uppercase tracking-wider">Favorite Competitions</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {competitions.map((c) => {
                const active = selectedComps.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => toggle(selectedComps, setSelectedComps, c.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--border)",
                      backgroundColor: active ? "var(--accent)" : "var(--surface-muted)",
                      color: active ? "#ffffff" : "var(--text)",
                    }}
                  >
                    {active && <Check className="h-3.5 w-3.5" />}
                    {c.name} ({c.format})
                  </button>
                );
              })}
            </div>
          </section>

          <section className="mt-6">
            <h2 className="text-sm font-bold uppercase tracking-wider">Favorite Teams</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {teams.slice(0, 24).map((t) => {
                const active = selectedTeams.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggle(selectedTeams, setSelectedTeams, t.id)}
                    className="flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs font-medium transition"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--border)",
                      backgroundColor: active ? "color-mix(in srgb, var(--accent) 18%, transparent)" : "var(--surface-muted)",
                    }}
                  >
                    <span className="truncate pr-2">{t.name}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="mt-6 space-y-2.5">
            <h2 className="text-sm font-bold uppercase tracking-wider">Notification Preferences</h2>
            {[
              { label: "Live score milestones", value: notifyLiveScores, set: setNotifyLiveScores },
              { label: "Wicket alerts", value: notifyWickets, set: setNotifyWickets },
              { label: "Prediction & leaderboard updates", value: notifyPredictions, set: setNotifyPredictions },
            ].map((item) => (
              <label
                key={item.label}
                className="flex items-center justify-between rounded-xl border px-4 py-3 text-sm cursor-pointer"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
              >
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.value}
                  onChange={(e) => item.set(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            ))}
          </section>

          {savedMsg && (
            <div className="mt-5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-400">
              {savedMsg}
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="rounded-xl px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
