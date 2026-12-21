import fs from "node:fs/promises";
import path from "node:path";
import AdmZip from "adm-zip";
import { CRICSHEET_COMPETITIONS } from "@krikbuzz/shared";
import { ARCHIVES_DIR, EXTRACTED_DIR, parseCliArg } from "./lib/cricsheet-utils.js";

function extractZipSafely(zipPath: string, targetDir: string): number {
  const zip = new AdmZip(zipPath);
  const resolvedTarget = path.resolve(targetDir);
  let count = 0;

  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const entryName = path.basename(entry.entryName);
    if (!entryName.endsWith(".json")) continue;

    const destPath = path.resolve(resolvedTarget, entryName);
    if (!destPath.startsWith(resolvedTarget + path.sep)) {
      throw new Error(`Unsafe zip entry path detected: ${entry.entryName}`);
    }

    const content = entry.getData();
    // Write synchronously per entry for predictable memory footprint
    zip.extractEntryTo(entry, resolvedTarget, false, true);
    void content;
    count++;
  }

  return count;
}

async function main() {
  await fs.mkdir(EXTRACTED_DIR, { recursive: true });

  const filterKey = parseCliArg("--competition");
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

    const extracted = extractZipSafely(zipPath, targetDir);
    console.log(`[OK] Extracted ${extracted} JSON files for ${comp.name} -> ${targetDir}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
