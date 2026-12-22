import type { MatchFormat, MatchStatus } from "@krikbuzz/shared";

export function normalizeFormat(raw: string | undefined): MatchFormat {
  const val = (raw ?? "").trim().toUpperCase();
  if (val.includes("T20") || val === "IT20") return "T20";
  if (val.includes("ODI") || val === "ODM" || val.includes("LIST A")) return "ODI";
  if (val.includes("TEST") || val === "MDM") return "TEST";
  if (val === "T10") return "T10";
  return "OTHER";
}

export function normalizeStatus(raw: string | undefined): MatchStatus {
  const val = (raw ?? "").trim().toUpperCase();
  if (val.includes("LIVE") || val.includes("IN PROGRESS") || val === "STARTED") return "LIVE";
  if (val.includes("UPCOMING") || val === "NS" || val === "SCHEDULED") return "UPCOMING";
  if (val.includes("ABANDON")) return "ABANDONED";
  if (val.includes("NO RESULT") || val === "NR") return "NO_RESULT";
  return "COMPLETED";
}
