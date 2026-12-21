import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "@krikbuzz/db";
import { CRICSHEET_ATTRIBUTION } from "@krikbuzz/shared";
import { REPORTS_DIR } from "./lib/cricsheet-utils.js";

async function main() {
  await fs.mkdir(REPORTS_DIR, { recursive: true });

  const [
    competitions,
    totalMatches,
    missingVenueMatches,
    incompleteMatches,
    totalPlayers,
    totalTeams,
    totalDeliveries,
    imports,
  ] = await Promise.all([
    prisma.competition.findMany({
      include: { _count: { select: { matches: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.match.count(),
    prisma.match.count({ where: { venueId: null } }),
    prisma.match.count({ where: { isComplete: false } }),
    prisma.player.count(),
    prisma.team.count(),
    prisma.delivery.count(),
    prisma.datasetImport.findMany({ orderBy: { startedAt: "desc" } }),
  ]);

  const report = {
    generatedAt: new Date().toISOString(),
    attribution: CRICSHEET_ATTRIBUTION,
    totals: {
      competitions: competitions.length,
      matches: totalMatches,
      teams: totalTeams,
      players: totalPlayers,
      deliveries: totalDeliveries,
    },
    dataQuality: {
      missingVenues: missingVenueMatches,
      incompleteInnings: incompleteMatches,
      duplicateRecordsDetected: imports.reduce((acc, i) => acc + i.duplicateMatches, 0),
      invalidRecordsDetected: imports.reduce((acc, i) => acc + i.invalidMatches, 0),
    },
    competitions: competitions.map((c) => ({
      key: c.key,
      name: c.name,
      format: c.format,
      matches: c._count.matches,
    })),
    imports,
  };

  const jsonPath = path.join(REPORTS_DIR, "dataset-report.json");
  await fs.writeFile(jsonPath, JSON.stringify(report, null, 2));

  const md = [
    "# Krikbuzz Live — Dataset Quality & Import Report",
    "",
    `Generated: ${report.generatedAt}`,
    `Source: ${CRICSHEET_ATTRIBUTION.attributionText}`,
    "",
    "## Totals",
    `- Competitions: ${report.totals.competitions}`,
    `- Matches: ${report.totals.matches}`,
    `- Teams: ${report.totals.teams}`,
    `- Players: ${report.totals.players}`,
    `- Deliveries: ${report.totals.deliveries}`,
    "",
    "## Data Quality",
    `- Missing venues: ${report.dataQuality.missingVenues}`,
    `- Incomplete innings: ${report.dataQuality.incompleteInnings}`,
    `- Duplicate records skipped: ${report.dataQuality.duplicateRecordsDetected}`,
    `- Invalid records skipped: ${report.dataQuality.invalidRecordsDetected}`,
    "",
    "## Competitions",
    ...report.competitions.map((c) => `- **${c.name}** (${c.format}): ${c.matches} matches`),
  ].join("\n");

  const mdPath = path.join(REPORTS_DIR, "dataset-report.md");
  await fs.writeFile(mdPath, md);

  console.log(`Dataset report written to ${jsonPath} and ${mdPath}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
