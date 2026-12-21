import fs from "node:fs/promises";
import path from "node:path";
import AdmZip from "adm-zip";
import { CRICSHEET_COMPETITIONS } from "@krikbuzz/shared";
import { ARCHIVES_DIR, EXTRACTED_DIR, parseCliArg } from "./lib/cricsheet-utils.js";

function extractZipSafely(zipPath: string, targetDir: string, limit?: number): number {
  const zip = new AdmZip(zipPath);
  const resolvedTarget = path.resolve(targetDir);

  let entries = zip
    .getEntries()
    .filter((e) => !e.isDirectory && path.basename(e.entryName).endsWith(".json"))
    .sort((a, b) =>
      path.basename(b.entryName).localeCompare(path.basename(a.entryName), undefined, {
        numeric: true,
      })
    );

  if (limit && limit > 0) {
    entries = entries.slice(0, limit);
  }

  let count = 0;
  for (const entry of entries) {
    const entryName = path.basename(entry.entryName);
    const destPath = path.resolve(resolvedTarget, entryName);
    if (!destPath.startsWith(resolvedTarget + path.sep)) {
      throw new Error(`Unsafe zip entry path detected: ${entry.entryName}`);
    }

    zip.extractEntryTo(entry, resolvedTarget, false, true);
    count++;
  }

  return count;
}

async function main() {
  await fs.mkdir(EXTRACTED_DIR, { recursive: true });

  const filterKey = parseCliArg("--competition");
  const limitArg = parseCliArg("--limit");
  const limit = limitArg ? Number.parseInt(limitArg, 10) : undefined;

  const targets = filterKey
    ? CRICSHEET_COMPETITIONS.filter((c) => c.key === filterKey)
    : CRICSHEET_COMPETITIONS;

  for (const comp of targets) {
    const zipPath = path.join(ARCHIVES_DIR, `${comp.key}_json.zip`);
    try {
      await fs.access(zipPath);
    } catch {
      console.log(`[SKIP] Archive not found for ${comp.key}: ${zipPath}`);
      continue;
    }

    const targetDir = path.join(EXTRACTED_DIR, comp.key);
    await fs.mkdir(targetDir, { recursive: true });

    const extracted = extractZipSafely(zipPath, targetDir, limit);
    console.log(`[OK] Extracted ${extracted} JSON files for ${comp.name} -> ${targetDir}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
