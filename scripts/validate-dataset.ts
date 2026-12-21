import fs from "node:fs/promises";
import path from "node:path";
import { CRICSHEET_COMPETITIONS } from "@krikbuzz/shared";
import {
  EXTRACTED_DIR,
  REPORTS_DIR,
  parseCliArg,
  validateCricsheetMatch,
  type ValidationIssue,
} from "./lib/cricsheet-utils.js";

async function main() {
  await fs.mkdir(REPORTS_DIR, { recursive: true });
  const filterKey = parseCliArg("--competition");
  const targets = filterKey
    ? CRICSHEET_COMPETITIONS.filter((c) => c.key === filterKey)
    : CRICSHEET_COMPETITIONS;

  const seenMatchIds = new Set<string>();
  const summary: Record<
    string,
    {
      totalFiles: number;
      validFiles: number;
      invalidFiles: number;
      duplicateIds: number;
      missingVenues: number;
      incompleteInnings: number;
      issues: ValidationIssue[];
    }
  > = {};

  for (const comp of targets) {
    const dir = path.join(EXTRACTED_DIR, comp.key);
    let files: string[];
    try {
      files = (await fs.readdir(dir)).filter((f) => f.endsWith(".json"));
    } catch {
      continue;
    }

    const stats = {
      totalFiles: files.length,
      validFiles: 0,
      invalidFiles: 0,
      duplicateIds: 0,
      missingVenues: 0,
      incompleteInnings: 0,
      issues: [] as ValidationIssue[],
    };

    for (const file of files) {
      const matchId = file.replace(/\.json$/i, "");
      if (seenMatchIds.has(matchId)) {
        stats.duplicateIds++;
      }
      seenMatchIds.add(matchId);

      try {
        const rawText = await fs.readFile(path.join(dir, file), "utf-8");
        const parsed = JSON.parse(rawText);
        const result = validateCricsheetMatch(parsed, `${comp.key}/${file}`);

        if (result.valid) {
          stats.validFiles++;
        } else {
          stats.invalidFiles++;
        }

        for (const issue of result.issues) {
          if (issue.reason.includes("venue")) stats.missingVenues++;
          if (issue.reason.includes("innings")) stats.incompleteInnings++;
          if (stats.issues.length < 50) stats.issues.push(issue);
        }
      } catch (err) {
        stats.invalidFiles++;
        if (stats.issues.length < 50) {
          stats.issues.push({
            file: `${comp.key}/${file}`,
            reason: `JSON parse error: ${err instanceof Error ? err.message : String(err)}`,
            severity: "error",
          });
        }
      }
    }

    summary[comp.key] = stats;
    console.log(
      `[VALIDATED] ${comp.name}: ${stats.validFiles}/${stats.totalFiles} valid, ${stats.invalidFiles} invalid, ${stats.duplicateIds} cross-comp duplicates`
    );
  }

  const outPath = path.join(REPORTS_DIR, "validation-report.json");
  await fs.writeFile(outPath, JSON.stringify({ generatedAt: new Date().toISOString(), summary }, null, 2));
  console.log(`Validation report written to ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
