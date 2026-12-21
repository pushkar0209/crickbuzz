import fs from "node:fs/promises";
import path from "node:path";
import { createWriteStream } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { CRICSHEET_COMPETITIONS } from "@krikbuzz/shared";
import { ARCHIVES_DIR, parseCliArg } from "./lib/cricsheet-utils.js";

async function downloadFile(url: string, destPath: string): Promise<{ bytes: number; skipped: boolean }> {
  const force = process.argv.includes("--force");
  try {
    const stat = await fs.stat(destPath);
    if (!force && stat.size > 0) {
      return { bytes: stat.size, skipped: true };
    }
  } catch {
    // File does not exist yet
  }

  const response = await fetch(url, {
    headers: {
      "User-Agent": "KrikbuzzLive/1.0 (+https://cricsheet.org/)",
    },
  });

  if (!response.ok || !response.body) {
    throw new Error(`HTTP ${response.status} ${response.statusText} while downloading ${url}`);
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("zip") && !contentType.includes("octet-stream")) {
    throw new Error(`Unexpected content-type "${contentType}" for ${url}`);
  }

  const tmpPath = `${destPath}.tmp`;
  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(tmpPath));
  await fs.rename(tmpPath, destPath);
  const stat = await fs.stat(destPath);
  return { bytes: stat.size, skipped: false };
}

async function main() {
  await fs.mkdir(ARCHIVES_DIR, { recursive: true });

  const filterKey = parseCliArg("--competition");
  const targets = filterKey
    ? CRICSHEET_COMPETITIONS.filter((c) => c.key === filterKey)
    : CRICSHEET_COMPETITIONS;

  if (targets.length === 0) {
    console.error(`No matching competition for --competition=${filterKey}`);
    process.exit(1);
  }

  console.log(`Downloading ${targets.length} Cricsheet JSON archive(s) to ${ARCHIVES_DIR}...`);

  for (const comp of targets) {
    const dest = path.join(ARCHIVES_DIR, `${comp.key}_json.zip`);
    try {
      const res = await downloadFile(comp.zipUrl, dest);
      const mb = (res.bytes / (1024 * 1024)).toFixed(2);
      console.log(
        `[OK] ${comp.name} (${comp.key}) -> ${path.basename(dest)} (${mb} MB)${res.skipped ? " [cached]" : ""}`
      );
    } catch (err) {
      console.error(`[FAIL] ${comp.name} (${comp.key}):`, err instanceof Error ? err.message : err);
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
