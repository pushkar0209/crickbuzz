import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { prisma } from "@krikbuzz/db";
import {
  CRICSHEET_ATTRIBUTION,
  CRICSHEET_COMPETITIONS,
  type CricsheetRawMatch,
} from "@krikbuzz/shared";
import {
  EXTRACTED_DIR,
  makeShortName,
  mapMatchFormat,
  parseCliArg,
  slugify,
  validateCricsheetMatch,
} from "./lib/cricsheet-utils.js";

const teamCache = new Map<string, string>();
const playerCache = new Map<string, string>();
const venueCache = new Map<string, string>();

async function ensureTeam(name: string, teamType?: string): Promise<string> {
  const key = name.trim();
  const cached = teamCache.get(key);
  if (cached) return cached;

  const slug = slugify(key) || `team-${crypto.randomUUID().slice(0, 8)}`;
  const team = await prisma.team.upsert({
    where: { name: key },
    update: {},
    create: {
      name: key,
      shortName: makeShortName(key),
      slug,
      teamType: teamType ?? "club",
    },
  });
  teamCache.set(key, team.id);
  return team.id;
}

async function ensurePlayer(name: string, cricsheetId?: string): Promise<string> {
  const cacheKey = cricsheetId ? `id:${cricsheetId}` : `name:${name.trim()}`;
  const cached = playerCache.get(cacheKey);
  if (cached) return cached;

  if (cricsheetId) {
    const byCricsheet = await prisma.player.findUnique({ where: { cricsheetId } });
    if (byCricsheet) {
      playerCache.set(cacheKey, byCricsheet.id);
      return byCricsheet.id;
    }
  }

  const baseSlug = slugify(name) || "player";
  const uniqueSlug = cricsheetId ? `${baseSlug}-${cricsheetId.slice(0, 6)}` : `${baseSlug}-${crypto.createHash("md5").update(name).digest("hex").slice(0, 6)}`;

  const player = await prisma.player.upsert({
    where: { slug: uniqueSlug },
    update: cricsheetId ? { cricsheetId } : {},
    create: {
      name: name.trim(),
      slug: uniqueSlug,
      cricsheetId: cricsheetId ?? null,
    },
  });
  playerCache.set(cacheKey, player.id);
  return player.id;
}

async function ensureVenue(name: string, city?: string): Promise<string> {
  const cleanName = name.trim();
  const cleanCity = city?.trim() ?? "";
  const cacheKey = `${cleanName}::${cleanCity}`;
  const cached = venueCache.get(cacheKey);
  if (cached) return cached;

  const venue = await prisma.venue.upsert({
    where: { name_city: { name: cleanName, city: cleanCity } },
    update: {},
    create: {
      name: cleanName,
      city: cleanCity || null,
    },
  });
  venueCache.set(cacheKey, venue.id);
  return venue.id;
}

function buildOutcomeText(info: CricsheetRawMatch["info"]): {
  outcomeText: string;
  status: "COMPLETED" | "NO_RESULT" | "ABANDONED";
} {
  const outcome = info.outcome;
  if (!outcome) return { outcomeText: "Result not recorded", status: "COMPLETED" };
  if (outcome.result === "no result") {
    return { outcomeText: "No result", status: "NO_RESULT" };
  }
  if (outcome.result === "tie") {
    const elim = outcome.eliminator ? ` (${outcome.eliminator} won Super Over)` : "";
    return { outcomeText: `Match tied${elim}`, status: "COMPLETED" };
  }
  if (outcome.result === "draw") {
    return { outcomeText: "Match drawn", status: "COMPLETED" };
  }
  if (outcome.winner) {
    if (outcome.by?.runs) {
      return {
        outcomeText: `${outcome.winner} won by ${outcome.by.runs} runs${outcome.method ? ` (${outcome.method})` : ""}`,
        status: "COMPLETED",
      };
    }
    if (outcome.by?.wickets) {
      return {
        outcomeText: `${outcome.winner} won by ${outcome.by.wickets} wickets${outcome.method ? ` (${outcome.method})` : ""}`,
        status: "COMPLETED",
      };
    }
    if (outcome.by?.innings) {
      return {
        outcomeText: `${outcome.winner} won by an innings`,
        status: "COMPLETED",
      };
    }
    return { outcomeText: `${outcome.winner} won`, status: "COMPLETED" };
  }
  return { outcomeText: "Completed", status: "COMPLETED" };
}

async function importMatchFile(
  filePath: string,
  sourceMatchId: string,
  competitionId: string,
  datasetImportId: string
): Promise<"imported" | "duplicate" | "invalid"> {
  const existing = await prisma.match.findUnique({
    where: { sourceMatchId },
    select: { id: true },
  });
  if (existing) {
    return "duplicate";
  }

  const rawText = await fs.readFile(filePath, "utf-8");
  const checksum = crypto.createHash("sha256").update(rawText).digest("hex");
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return "invalid";
  }

  const validation = validateCricsheetMatch(parsed, sourceMatchId);
  if (!validation.valid || !validation.data) {
    return "invalid";
  }

  const matchData = validation.data;
  const info = matchData.info;
  const format = mapMatchFormat(info.match_type);
  const teamAName = info.teams[0];
  const teamBName = info.teams[1];

  const [teamAId, teamBId] = await Promise.all([
    ensureTeam(teamAName, info.team_type),
    ensureTeam(teamBName, info.team_type),
  ]);

  const winnerTeamId =
    info.outcome?.winner === teamAName
      ? teamAId
      : info.outcome?.winner === teamBName
        ? teamBId
        : info.outcome?.winner
          ? await ensureTeam(info.outcome.winner, info.team_type)
          : null;

  const tossWinnerId =
    info.toss?.winner === teamAName
      ? teamAId
      : info.toss?.winner === teamBName
        ? teamBId
        : null;

  const venueId = info.venue ? await ensureVenue(info.venue, info.city) : null;

  const seasonName = info.season ? String(info.season) : info.dates[0].slice(0, 4);
  const season = await prisma.season.upsert({
    where: { competitionId_name: { competitionId, name: seasonName } },
    update: {},
    create: { competitionId, name: seasonName },
  });

  const registryPeople = info.registry?.people ?? {};
  const playerIdMap = new Map<string, string>();
  const matchPlayerRows: Array<{ playerId: string; teamId: string }> = [];

  for (const [teamName, players] of Object.entries(info.players ?? {})) {
    const tId = teamName === teamAName ? teamAId : teamName === teamBName ? teamBId : await ensureTeam(teamName);
    for (const pName of players) {
      const pId = await ensurePlayer(pName, registryPeople[pName]);
      playerIdMap.set(pName, pId);
      matchPlayerRows.push({ playerId: pId, teamId: tId });
    }
  }

  async function resolvePlayerId(name: string): Promise<string> {
    const existingId = playerIdMap.get(name);
    if (existingId) return existingId;
    const id = await ensurePlayer(name, registryPeople[name]);
    playerIdMap.set(name, id);
    return id;
  }

  const provenance = await prisma.dataProvenance.upsert({
    where: {
      sourceName_sourceIdentifier: {
        sourceName: CRICSHEET_ATTRIBUTION.sourceName,
        sourceIdentifier: sourceMatchId,
      },
    },
    update: { checksum, dataVersion: matchData.meta.data_version },
    create: {
      datasetImportId,
      sourceName: CRICSHEET_ATTRIBUTION.sourceName,
      sourceIdentifier: sourceMatchId,
      dataVersion: matchData.meta.data_version,
      licenseName: CRICSHEET_ATTRIBUTION.licenseName,
      licenseUrl: CRICSHEET_ATTRIBUTION.licenseUrl,
      attributionText: CRICSHEET_ATTRIBUTION.attributionText,
      checksum,
    },
  });

  const { outcomeText, status } = buildOutcomeText(info);
  const startDate = new Date(info.dates[0]);
  const endDate = info.dates.length > 1 ? new Date(info.dates[info.dates.length - 1]) : null;
  const ballsPerOver = info.balls_per_over ?? 6;

  const createdMatch = await prisma.match.create({
    data: {
      sourceMatchId,
      provenanceId: provenance.id,
      competitionId,
      seasonId: season.id,
      venueId,
      teamAId,
      teamBId,
      winnerTeamId,
      tossWinnerId,
      tossDecision: info.toss?.decision ?? null,
      format,
      gender: info.gender ?? "male",
      status,
      matchNumber: info.event?.match_number ?? null,
      stage: info.event?.stage ?? null,
      startDate,
      endDate,
      oversLimit: info.overs ?? null,
      ballsPerOver,
      outcomeText,
      outcomeResult: info.outcome?.result ?? null,
      outcomeByRuns: info.outcome?.by?.runs ?? null,
      outcomeByWickets: info.outcome?.by?.wickets ?? null,
      outcomeMethod: info.outcome?.method ?? null,
      playerOfMatchName: info.player_of_match?.[0] ?? null,
      isComplete: (matchData.innings?.length ?? 0) > 0,
    },
  });

  if (matchPlayerRows.length > 0) {
    await prisma.matchPlayer.createMany({
      data: matchPlayerRows.map((mp) => ({ matchId: createdMatch.id, ...mp })),
      skipDuplicates: true,
    });
  }

  for (let idx = 0; idx < (matchData.innings ?? []).length; idx++) {
    const inn = matchData.innings[idx];
    const battingTeamId =
      inn.team === teamAName ? teamAId : inn.team === teamBName ? teamBId : await ensureTeam(inn.team);
    const bowlingTeamId = battingTeamId === teamAId ? teamBId : teamAId;

    let totalRuns = 0;
    let totalWickets = 0;
    let legalBalls = 0;
    let extrasTotal = 0;
    let wides = 0;
    let noballs = 0;
    let byes = 0;
    let legbyes = 0;
    let penalty = 0;

    const batterStats = new Map<
      string,
      { order: number; runs: number; balls: number; fours: number; sixes: number; isNotOut: boolean; dismissalText?: string }
    >();
    const bowlerStats = new Map<
      string,
      { order: number; ballsBowled: number; runsConceded: number; wickets: number; wides: number; noballs: number; maidens: number }
    >();
    let battingOrderCounter = 1;
    let bowlingOrderCounter = 1;

    const deliveriesData: Array<{
      overNumber: number;
      ballInOver: number;
      sequenceNo: number;
      batterId: string;
      bowlerId: string;
      nonStrikerId: string;
      batterRuns: number;
      extrasRuns: number;
      totalRuns: number;
      wides: number;
      noballs: number;
      byes: number;
      legbyes: number;
      penalty: number;
      isFour: boolean;
      isSix: boolean;
      isDot: boolean;
      isWicket: boolean;
      wicketInfo?: {
        playerOutId: string;
        kind: string;
        fielderName?: string;
        wicketNo: number;
        teamScore: number;
        overDecimal: number;
      };
    }> = [];

    let sequenceNo = 1;
    for (const overObj of inn.overs ?? []) {
      let overRunsForBowler = 0;
      let overLegalBalls = 0;
      let overBowlerId: string | null = null;
      let ballInOver = 0;

      for (const del of overObj.deliveries ?? []) {
        const batterId = await resolvePlayerId(del.batter);
        const bowlerId = await resolvePlayerId(del.bowler);
        const nonStrikerId = await resolvePlayerId(del.non_striker);
        overBowlerId = bowlerId;

        const w = del.extras?.wides ?? 0;
        const nb = del.extras?.noballs ?? 0;
        const b = del.extras?.byes ?? 0;
        const lb = del.extras?.legbyes ?? 0;
        const pen = del.extras?.penalty ?? 0;
        const isLegal = w === 0 && nb === 0;

        if (isLegal) {
          legalBalls++;
          overLegalBalls++;
          ballInOver++;
        }

        totalRuns += del.runs.total;
        extrasTotal += del.runs.extras;
        wides += w;
        noballs += nb;
        byes += b;
        legbyes += lb;
        penalty += pen;

        const isFour = del.runs.batter === 4;
        const isSix = del.runs.batter === 6;
        const isDot = del.runs.total === 0;

        if (!batterStats.has(batterId)) {
          batterStats.set(batterId, {
            order: battingOrderCounter++,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            isNotOut: true,
          });
        }
        const bs = batterStats.get(batterId)!;
        bs.runs += del.runs.batter;
        if (w === 0) bs.balls += 1;
        if (isFour) bs.fours += 1;
        if (isSix) bs.sixes += 1;

        if (!batterStats.has(nonStrikerId)) {
          batterStats.set(nonStrikerId, {
            order: battingOrderCounter++,
            runs: 0,
            balls: 0,
            fours: 0,
            sixes: 0,
            isNotOut: true,
          });
        }

        if (!bowlerStats.has(bowlerId)) {
          bowlerStats.set(bowlerId, {
            order: bowlingOrderCounter++,
            ballsBowled: 0,
            runsConceded: 0,
            wickets: 0,
            wides: 0,
            noballs: 0,
            maidens: 0,
          });
        }
        const bws = bowlerStats.get(bowlerId)!;
        if (isLegal) bws.ballsBowled += 1;
        const bowlerRuns = del.runs.batter + w + nb;
        bws.runsConceded += bowlerRuns;
        overRunsForBowler += bowlerRuns;
        if (w > 0) bws.wides += 1;
        if (nb > 0) bws.noballs += 1;

        let wicketInfo: (typeof deliveriesData)[number]["wicketInfo"];
        const hasWicket = Array.isArray(del.wickets) && del.wickets.length > 0;
        if (hasWicket) {
          const wkt = del.wickets![0];
          totalWickets++;
          const playerOutId = await resolvePlayerId(wkt.player_out);
          if (!batterStats.has(playerOutId)) {
            batterStats.set(playerOutId, {
              order: battingOrderCounter++,
              runs: 0,
              balls: 0,
              fours: 0,
              sixes: 0,
              isNotOut: false,
            });
          }
          const outStat = batterStats.get(playerOutId)!;
          outStat.isNotOut = false;
          outStat.dismissalText = wkt.kind;

          const bowlerCredited = !["run out", "retired hurt", "retired out", "obstructing the field"].includes(
            wkt.kind.toLowerCase()
          );
          if (bowlerCredited) bws.wickets += 1;

          const overDec = Number(`${overObj.over}.${Math.max(1, ballInOver)}`);
          wicketInfo = {
            playerOutId,
            kind: wkt.kind,
            fielderName: wkt.fielders?.[0]?.name,
            wicketNo: totalWickets,
            teamScore: totalRuns,
            overDecimal: overDec,
          };
        }

        deliveriesData.push({
          overNumber: overObj.over,
          ballInOver: ballInOver || 1,
          sequenceNo: sequenceNo++,
          batterId,
          bowlerId,
          nonStrikerId,
          batterRuns: del.runs.batter,
          extrasRuns: del.runs.extras,
          totalRuns: del.runs.total,
          wides: w,
          noballs: nb,
          byes: b,
          legbyes: lb,
          penalty: pen,
          isFour,
          isSix,
          isDot,
          isWicket: hasWicket,
          wicketInfo,
        });
      }

      if (overBowlerId && overLegalBalls === ballsPerOver && overRunsForBowler === 0) {
        bowlerStats.get(overBowlerId)!.maidens += 1;
      }
    }

    const totalOvers = Number(`${Math.floor(legalBalls / ballsPerOver)}.${legalBalls % ballsPerOver}`);

    const createdInnings = await prisma.innings.create({
      data: {
        matchId: createdMatch.id,
        inningsNumber: idx + 1,
        battingTeamId,
        totalRuns,
        totalWickets,
        totalOvers,
        extrasTotal,
        wides,
        noballs,
        byes,
        legbyes,
        penalty,
        targetRuns: inn.target?.runs ?? null,
        isSuperOver: Boolean(inn.super_over),
        isDeclared: Boolean(inn.declared),
        isForfeited: Boolean(inn.forfeited),
      },
    });

    if (deliveriesData.length > 0) {
      await prisma.delivery.createMany({
        data: deliveriesData.map(({ wicketInfo: _w, ...d }) => ({
          inningsId: createdInnings.id,
          ...d,
        })),
      });

      const wicketRows = deliveriesData.filter((d) => d.wicketInfo);
      if (wicketRows.length > 0) {
        const dbDeliveries = await prisma.delivery.findMany({
          where: {
            inningsId: createdInnings.id,
            isWicket: true,
          },
          select: { id: true, sequenceNo: true },
        });
        const seqToId = new Map(dbDeliveries.map((d) => [d.sequenceNo, d.id]));
        await prisma.wicket.createMany({
          data: wicketRows.map((d) => ({
            inningsId: createdInnings.id,
            deliveryId: seqToId.get(d.sequenceNo)!,
            playerOutId: d.wicketInfo!.playerOutId,
            kind: d.wicketInfo!.kind,
            fielderName: d.wicketInfo!.fielderName ?? null,
            wicketNo: d.wicketInfo!.wicketNo,
            teamScore: d.wicketInfo!.teamScore,
            overDecimal: d.wicketInfo!.overDecimal,
          })),
        });
      }
    }

    const battingRows = Array.from(batterStats.entries()).map(([playerId, s]) => ({
      matchId: createdMatch.id,
      inningsId: createdInnings.id,
      teamId: battingTeamId,
      playerId,
      battingOrder: s.order,
      runs: s.runs,
      balls: s.balls,
      fours: s.fours,
      sixes: s.sixes,
      strikeRate: s.balls > 0 ? Number(((s.runs / s.balls) * 100).toFixed(2)) : 0,
      isNotOut: s.isNotOut,
      dismissalText: s.dismissalText ?? null,
    }));

    if (battingRows.length > 0) {
      await prisma.battingScorecard.createMany({ data: battingRows });
    }

    const bowlingRows = Array.from(bowlerStats.entries()).map(([playerId, s]) => {
      const overs = Number(`${Math.floor(s.ballsBowled / ballsPerOver)}.${s.ballsBowled % ballsPerOver}`);
      const oversDecimal = s.ballsBowled / ballsPerOver;
      return {
        matchId: createdMatch.id,
        inningsId: createdInnings.id,
        teamId: bowlingTeamId,
        playerId,
        bowlingOrder: s.order,
        overs,
        ballsBowled: s.ballsBowled,
        maidens: s.maidens,
        runsConceded: s.runsConceded,
        wickets: s.wickets,
        economy: oversDecimal > 0 ? Number((s.runsConceded / oversDecimal).toFixed(2)) : 0,
        wides: s.wides,
        noballs: s.noballs,
      };
    });

    if (bowlingRows.length > 0) {
      await prisma.bowlingScorecard.createMany({ data: bowlingRows });
    }
  }

  return "imported";
}

async function main() {
  const filterKey = parseCliArg("--competition");
  const limitArg = parseCliArg("--limit");
  const limit = limitArg ? Number.parseInt(limitArg, 10) : undefined;

  const targets = filterKey
    ? CRICSHEET_COMPETITIONS.filter((c) => c.key === filterKey)
    : CRICSHEET_COMPETITIONS;

  for (const comp of targets) {
    const dir = path.join(EXTRACTED_DIR, comp.key);
    let files: string[];
    try {
      files = (await fs.readdir(dir))
        .filter((f) => f.endsWith(".json"))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    } catch {
      console.log(`[SKIP] No extracted directory for ${comp.key}`);
      continue;
    }

    const selectedFiles = limit && limit > 0 ? files.slice(0, limit) : files;

    const competition = await prisma.competition.upsert({
      where: { key: comp.key },
      update: { name: comp.name, shortName: comp.shortName, format: comp.format, gender: comp.gender },
      create: {
        key: comp.key,
        name: comp.name,
        shortName: comp.shortName,
        format: comp.format,
        gender: comp.gender,
      },
    });

    const importJob = await prisma.datasetImport.create({
      data: {
        sourceName: CRICSHEET_ATTRIBUTION.sourceName,
        competitionKey: comp.key,
        datasetUrl: comp.zipUrl,
        status: "RUNNING",
        totalFiles: selectedFiles.length,
      },
    });

    let imported = 0;
    let duplicate = 0;
    let invalid = 0;

    for (const file of selectedFiles) {
      const sourceMatchId = file.replace(/\.json$/i, "");
      try {
        const res = await importMatchFile(
          path.join(dir, file),
          sourceMatchId,
          competition.id,
          importJob.id
        );
        if (res === "imported") imported++;
        else if (res === "duplicate") duplicate++;
        else invalid++;
      } catch (err) {
        invalid++;
        console.error(`[ERR] ${comp.key}/${file}:`, err instanceof Error ? err.message : err);
      }
    }

    await prisma.datasetImport.update({
      where: { id: importJob.id },
      data: {
        status: invalid > 0 && imported === 0 ? "FAILED" : invalid > 0 ? "PARTIAL" : "COMPLETED",
        importedMatches: imported,
        duplicateMatches: duplicate,
        invalidMatches: invalid,
        completedAt: new Date(),
      },
    });

    console.log(
      `[IMPORTED] ${comp.name}: ${imported} new, ${duplicate} duplicates, ${invalid} invalid (out of ${selectedFiles.length})`
    );
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
