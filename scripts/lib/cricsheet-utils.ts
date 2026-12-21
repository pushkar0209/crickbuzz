import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import type { CricsheetRawMatch, MatchFormat } from "@krikbuzz/shared";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, "../..");
dotenv.config({ path: path.join(ROOT_DIR, ".env") });

export const ARCHIVES_DIR = path.join(ROOT_DIR, "data", "cricsheet", "archives");
export const EXTRACTED_DIR = path.join(ROOT_DIR, "data", "cricsheet", "extracted");
export const REPORTS_DIR = path.join(ROOT_DIR, "data", "cricsheet", "reports");

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function makeShortName(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) {
    return words[0].slice(0, 4).toUpperCase();
  }
  return words
    .map((w) => w[0])
    .join("")
    .slice(0, 5)
    .toUpperCase();
}

export function mapMatchFormat(matchType: string): MatchFormat {
  const normalized = matchType.trim().toUpperCase();
  if (normalized === "T20" || normalized === "IT20") return "T20";
  if (normalized === "ODI" || normalized === "ODM") return "ODI";
  if (normalized === "TEST" || normalized === "MDM") return "TEST";
  if (normalized === "T10") return "T10";
  if (normalized === "THE_HUNDRED") return "THE_HUNDRED";
  return "OTHER";
}

export function parseCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const prefix = `${flag}=`;
  const eqArg = process.argv.find((a) => a.startsWith(prefix));
  return eqArg ? eqArg.slice(prefix.length) : undefined;
}

export interface ValidationIssue {
  file: string;
  reason: string;
  severity: "error" | "warning";
}

export function validateCricsheetMatch(
  raw: unknown,
  fileName: string
): { valid: boolean; data?: CricsheetRawMatch; issues: ValidationIssue[] } {
  const issues: ValidationIssue[] = [];
  if (!raw || typeof raw !== "object") {
    issues.push({ file: fileName, reason: "Root JSON is not an object", severity: "error" });
    return { valid: false, issues };
  }

  const obj = raw as Partial<CricsheetRawMatch>;
  if (!obj.meta || !obj.meta.data_version) {
    issues.push({ file: fileName, reason: "Missing meta.data_version", severity: "error" });
  }
  if (!obj.info) {
    issues.push({ file: fileName, reason: "Missing info object", severity: "error" });
    return { valid: false, issues };
  }
  if (!Array.isArray(obj.info.teams) || obj.info.teams.length < 2) {
    issues.push({ file: fileName, reason: "Missing or incomplete info.teams", severity: "error" });
  }
  if (!Array.isArray(obj.info.dates) || obj.info.dates.length === 0) {
    issues.push({ file: fileName, reason: "Missing info.dates", severity: "error" });
  }
  if (!obj.info.match_type) {
    issues.push({ file: fileName, reason: "Missing info.match_type", severity: "error" });
  }
  if (!obj.info.players || typeof obj.info.players !== "object") {
    issues.push({ file: fileName, reason: "Missing info.players", severity: "warning" });
  }
  if (!obj.info.venue) {
    issues.push({ file: fileName, reason: "Missing info.venue", severity: "warning" });
  }
  if (!Array.isArray(obj.innings) || obj.innings.length === 0) {
    issues.push({ file: fileName, reason: "No innings recorded", severity: "warning" });
  }

  const hasError = issues.some((i) => i.severity === "error");
  return {
    valid: !hasError,
    data: !hasError ? (obj as CricsheetRawMatch) : undefined,
    issues,
  };
}
