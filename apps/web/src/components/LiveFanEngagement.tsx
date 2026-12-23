"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquare, Send, Target, Flag, BarChart2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/components/Providers";
import type { LiveMatchState } from "@/hooks/useLiveMatch";

interface ChatMsg {
  id: string;
  content: string;
  createdAt: string;
  user: { id: string; username: string; displayName: string; reputation: number };
  reactionCounts: Record<string, number>;
}

interface PollItem {
  id: string;
  question: string;
  options: string[];
  counts: number[];
  totalVotes: number;
  userVote: number | null;
}

export function LiveFanEngagement({ match }: { match: LiveMatchState }) {
  const { user, accessToken } = useAuth();
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [chatText, setChatText] = useState("");
  const [predStatus, setPredStatus] = useState<string | null>(null);

  const inn = match.innings[match.currentInningsIndex];
  const nextOver = Math.floor((inn?.legalBalls ?? 0) / match.ballsPerOver) + 1;

  const loadSocial = () => {
    apiFetch<{ messages: ChatMsg[] }>(`/api/v1/social/matches/${match.matchId}/chat`)
      .then((res) => setMessages(res.messages))
      .catch(() => {});
    apiFetch<{ polls: PollItem[] }>(`/api/v1/social/matches/${match.matchId}/polls`, {
      token: accessToken,
    })
      .then((res) => setPolls(res.polls))
      .catch(() => {});
  };

  useEffect(() => {
    loadSocial();
    const id = setInterval(loadSocial, 5000);
    return () => clearInterval(id);
  }, [match.matchId, accessToken]);

  async function submitPrediction(
    type: "MATCH_WINNER" | "NEXT_OVER_RUNS" | "NEXT_OVER_WICKET",
    predictedValue: string,
    targetOver = 0
  ) {
    if (!accessToken) {
      setPredStatus("Sign in to submit predictions and earn Fan Points.");
      return;
    }
    try {
      await apiFetch("/api/v1/arena/predictions", {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({
          matchId: match.matchId,
          type,
          targetOver,
          predictedValue,
        }),
      });
      setPredStatus(`Prediction locked: ${predictedValue}!`);
    } catch (err) {
      setPredStatus(err instanceof Error ? err.message : "Prediction failed");
    }
  }

  async function sendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || !chatText.trim()) return;
    const res = await apiFetch<{ message: ChatMsg }>(
      `/api/v1/social/matches/${match.matchId}/chat`,
      {
        method: "POST",
        token: accessToken,
        body: JSON.stringify({ content: chatText.trim() }),
      }
    );
    setMessages((prev) => [...prev, res.message]);
    setChatText("");
  }

  async function reactToMsg(messageId: string, emoji: string) {
    if (!accessToken) return;
    await apiFetch(`/api/v1/social/chat/${messageId}/react`, {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ emoji }),
    });
    loadSocial();
  }

  async function reportMsg(messageId: string) {
    if (!accessToken) return;
    await apiFetch(`/api/v1/social/chat/${messageId}/report`, {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ reason: "Flagged by fan in live chat" }),
    });
  }

  async function votePoll(pollId: string, optionIndex: number) {
    if (!accessToken) return;
    await apiFetch(`/api/v1/social/polls/${pollId}/vote`, {
      method: "POST",
      token: accessToken,
      body: JSON.stringify({ optionIndex }),
    });
    loadSocial();
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      {/* Predictions & Polls */}
      <section
        className="rounded-2xl border p-5 space-y-5"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div>
          <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: "var(--gold)" }}>
            <Target className="h-4 w-4" /> Live Fan Predictions
          </h2>
          <p className="mt-1 text-xs" style={{ color: "var(--text-muted)" }}>
            Free-to-play predictions settled automatically as overs complete.
          </p>

          <div className="mt-3 space-y-3">
            <div>
              <div className="mb-1.5 text-xs font-semibold">Over {nextOver} Runs (+20 pts)</div>
              <div className="grid grid-cols-3 gap-2">
                {["0-6", "7-11", "12+"].map((bucket) => (
                  <button
                    key={bucket}
                    type="button"
                    onClick={() => submitPrediction("NEXT_OVER_RUNS", bucket, nextOver)}
                    className="rounded-xl border py-2 text-xs font-bold transition hover:opacity-80"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
                  >
                    {bucket} runs
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold">Match Winner (+50 pts)</div>
              <div className="grid grid-cols-2 gap-2">
                {[match.teamA, match.teamB].map((team) => (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => submitPrediction("MATCH_WINNER", team.id, 0)}
                    className="rounded-xl border py-2 text-xs font-bold transition hover:opacity-80"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--surface-muted)" }}
                  >
                    {team.name}
                  </button>
                ))}
              </div>
            </div>

            {predStatus && (
              <p className="text-xs font-medium" style={{ color: "var(--accent)" }}>
                {predStatus}
              </p>
            )}
          </div>
        </div>

        {/* Live Match Polls */}
        {polls.length > 0 && (
          <div className="border-t pt-4" style={{ borderColor: "var(--border)" }}>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider">
              <BarChart2 className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
              Live Fan Poll
            </h3>
            {polls.map((poll) => (
              <div key={poll.id} className="space-y-2">
                <div className="text-sm font-semibold">{poll.question}</div>
                {poll.options.map((opt, idx) => {
                  const count = poll.counts[idx] ?? 0;
                  const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                  const picked = poll.userVote === idx;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={poll.userVote !== null || !user}
                      onClick={() => votePoll(poll.id, idx)}
                      className="w-full rounded-xl border p-2.5 text-left text-xs transition"
                      style={{
                        borderColor: picked ? "var(--accent)" : "var(--border)",
                        backgroundColor: "var(--surface-muted)",
                      }}
                    >
                      <div className="flex justify-between font-semibold">
                        <span>{opt}</span>
                        <span>{pct}% ({count})</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Live Fan Chat */}
      <section
        className="flex flex-col rounded-2xl border p-5"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
          <MessageSquare className="h-4 w-4" /> Match Fan Chat
        </h2>

        <div className="flex-1 space-y-2.5 overflow-y-auto pr-1" style={{ maxHeight: 280 }}>
          {messages.length === 0 ? (
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              No messages yet. Start the match conversation!
            </p>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className="rounded-xl p-3 text-xs"
                style={{ backgroundColor: "var(--surface-muted)" }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold">
                    {m.user.displayName}{" "}
                    <span className="font-normal" style={{ color: "var(--text-muted)" }}>
                      @{m.user.username}
                    </span>
                  </span>
                  {user && (
                    <button
                      type="button"
                      onClick={() => reportMsg(m.id)}
                      title="Report message"
                      className="opacity-50 hover:opacity-100"
                    >
                      <Flag className="h-3 w-3" />
                    </button>
                  )}
                </div>
                <p className="mt-1 text-sm">{m.content}</p>
                <div className="mt-2 flex gap-1.5">
                  {["🔥", "👏", "🏏", "🤯"].map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => reactToMsg(m.id, emoji)}
                      className="rounded-md border px-1.5 py-0.5 text-[11px]"
                      style={{ borderColor: "var(--border)" }}
                    >
                      {emoji} {m.reactionCounts[emoji] ?? 0}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>

        {user ? (
          <form onSubmit={sendChat} className="mt-3 flex gap-2">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Say something about the match..."
              maxLength={500}
              className="flex-1 rounded-xl border px-3 py-2 text-xs outline-none"
              style={{ backgroundColor: "var(--surface-muted)", borderColor: "var(--border)" }}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold text-white"
              style={{ backgroundColor: "var(--accent)" }}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        ) : (
          <p className="mt-3 text-xs" style={{ color: "var(--text-muted)" }}>
            <Link href="/login" className="font-semibold underline" style={{ color: "var(--accent)" }}>
              Sign in
            </Link>{" "}
            to join fan chat and polls.
          </p>
        )}
      </section>
    </div>
  );
}
