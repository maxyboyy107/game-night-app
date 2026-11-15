import { randomInt } from "node:crypto";
import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { Router, type IRouter, type Request, type Response } from "express";
import {
  activeGameNightTable,
  db,
  familyHouseRulesTable,
  familyMembersTable,
  gameLogContextTable,
  gameNightEventsTable,
  gameNightsTable,
  gameSessionsTable,
  gameVariationsTable,
  gnInventoryItemsTable,
  gnMembersTable,
  localGamesTable,
  type LocalScorekeeperMode,
  userProfilesTable,
} from "@workspace/db";
import { signedInUserId } from "../lib/adminAuth";
import { loadCatalogState } from "../lib/catalogPersistence";

const router: IRouter = Router();
const JOIN_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
type ScorekeeperModeInput = LocalScorekeeperMode;
type ParseResult<T> = { success: true; data: T } | { success: false };
type FamilyProfilePatch = {
  name?: string;
  color?: string | null;
  avatar?: string | null;
  isActive?: boolean;
};
type LocalGamePatch = {
  title?: string;
  description?: string;
  players?: string;
  duration?: string;
  rules?: string[];
  scorekeeperModes?: LocalScorekeeperMode[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

const scorekeeperModesSchema = {
  safeParse(value: unknown): ParseResult<ScorekeeperModeInput[]> {
    if (!Array.isArray(value) || value.length < 1 || value.length > 20) return { success: false };
    const ids = new Set<string>();
    const modes: ScorekeeperModeInput[] = [];
    for (const candidate of value) {
      if (!isRecord(candidate) || !hasOnlyKeys(candidate, ["id", "name", "strategy", "direction", "targetScore"])) {
        return { success: false };
      }
      const id = typeof candidate.id === "string" ? candidate.id.trim() : "";
      const name = typeof candidate.name === "string" ? candidate.name.trim() : "";
      const strategy = candidate.strategy;
      const direction = candidate.direction;
      const targetScore = candidate.targetScore;
      if (!id || id.length > 80 || ids.has(id) || !name || name.length > 80) return { success: false };
      if (strategy !== "points" && strategy !== "winner" && strategy !== "target" && strategy !== "rounds") {
        return { success: false };
      }
      if (direction !== undefined && direction !== "highest" && direction !== "lowest") return { success: false };
      if (targetScore !== undefined && (typeof targetScore !== "number" || !Number.isSafeInteger(targetScore) || targetScore < 1)) {
        return { success: false };
      }
      if (strategy === "target" ? targetScore === undefined || direction !== undefined : targetScore !== undefined) {
        return { success: false };
      }
      if (strategy === "winner" && direction !== undefined) return { success: false };
      ids.add(id);
      modes.push({
        id,
        name,
        strategy,
        ...(direction === undefined ? {} : { direction }),
        ...(targetScore === undefined ? {} : { targetScore }),
      });
    }
    return { success: true, data: modes };
  },
};

function parseFamilyProfile(value: unknown, partial: boolean): ParseResult<FamilyProfilePatch> {
  if (!isRecord(value) || !hasOnlyKeys(value, ["name", "color", "avatar", "isActive"])) return { success: false };
  const parsed: FamilyProfilePatch = {};
  if ("name" in value) {
    if (typeof value.name !== "string") return { success: false };
    const name = value.name.trim();
    if (!name || name.length > 32) return { success: false };
    parsed.name = name;
  } else if (!partial) {
    return { success: false };
  }
  if ("color" in value) {
    if (value.color === null) parsed.color = null;
    else if (typeof value.color === "string" && /^#[0-9a-f]{6}$/i.test(value.color)) parsed.color = value.color;
    else return { success: false };
  }
  if ("avatar" in value) {
    if (value.avatar !== null && (typeof value.avatar !== "string" || value.avatar.trim().length > 120)) {
      return { success: false };
    }
    parsed.avatar = typeof value.avatar === "string" ? value.avatar.trim() || null : null;
  }
  if ("isActive" in value) {
    if (typeof value.isActive !== "boolean") return { success: false };
    parsed.isActive = value.isActive;
  }
  if (partial && Object.keys(parsed).length === 0) return { success: false };
  return { success: true, data: parsed };
}

const createFamilyProfileSchema = {
  safeParse(value: unknown): ParseResult<FamilyProfilePatch & { name: string }> {
    const parsed = parseFamilyProfile(value, false);
    if (!parsed.success || parsed.data.name === undefined) return { success: false };
    return { success: true, data: { ...parsed.data, name: parsed.data.name } };
  },
};

const updateFamilyProfileSchema = {
  safeParse(value: unknown): ParseResult<FamilyProfilePatch> {
    return parseFamilyProfile(value, true);
  },
};

function parseLocalGame(value: unknown, partial: boolean): ParseResult<LocalGamePatch> {
  const allowed = ["title", "description", "players", "duration", "rules", "scorekeeperModes"];
  if (!isRecord(value) || !hasOnlyKeys(value, allowed)) return { success: false };
  const parsed: LocalGamePatch = {};
  for (const [key, maxLength] of [["title", 120], ["description", 4000], ["players", 80], ["duration", 80]] as const) {
    if (!(key in value)) {
      if (key === "title" && !partial) return { success: false };
      continue;
    }
    if (typeof value[key] !== "string") return { success: false };
    const text = (value[key] as string).trim();
    if (text.length > maxLength || (key === "title" && !text)) return { success: false };
    parsed[key] = text;
  }
  if ("rules" in value) {
    if (!Array.isArray(value.rules) || value.rules.length > 100) return { success: false };
    const rules: string[] = [];
    for (const rule of value.rules) {
      if (typeof rule !== "string" || !rule.trim() || rule.trim().length > 1000) return { success: false };
      rules.push(rule.trim());
    }
    parsed.rules = rules;
  }
  if ("scorekeeperModes" in value) {
    const modes = scorekeeperModesSchema.safeParse(value.scorekeeperModes);
    if (!modes.success) return { success: false };
    parsed.scorekeeperModes = modes.data;
  } else if (!partial) {
    return { success: false };
  }
  if (partial && Object.keys(parsed).length === 0) return { success: false };
  return { success: true, data: parsed };
}

const createLocalGameSchema = {
  safeParse(value: unknown): ParseResult<LocalGamePatch & { title: string; scorekeeperModes: LocalScorekeeperMode[] }> {
    const parsed = parseLocalGame(value, false);
    if (!parsed.success || parsed.data.title === undefined || parsed.data.scorekeeperModes === undefined) {
      return { success: false };
    }
    return {
      success: true,
      data: {
        ...parsed.data,
        title: parsed.data.title,
        scorekeeperModes: parsed.data.scorekeeperModes,
      },
    };
  },
};

const updateLocalGameSchema = {
  safeParse(value: unknown): ParseResult<LocalGamePatch> {
    return parseLocalGame(value, true);
  },
};

type GameNightSession = typeof gameSessionsTable.$inferSelect & Pick<
  typeof gameLogContextTable.$inferSelect,
  "gameNightId" | "gameNightEventId" | "playedAt"
>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

function requireUser(req: Request, res: Response): string | null {
  const userId = signedInUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Sign in required." });
    return null;
  }
  return userId;
}

function newJoinCode(): string {
  return Array.from({ length: 4 }, () => JOIN_ALPHABET[randomInt(JOIN_ALPHABET.length)]).join("");
}

async function ensureUserProfile(userId: string): Promise<void> {
  const suffix = userId.replace(/[^a-zA-Z0-9]/g, "").slice(-10).toLowerCase() || "player";
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const username = attempt === 0
      ? `player_${suffix}`
      : `p_${suffix}_${randomInt(36 ** 4).toString(36).padStart(4, "0")}`;
    await db.insert(userProfilesTable).values({ userId, username }).onConflictDoNothing();
    const [profile] = await db.select({ userId: userProfilesTable.userId })
      .from(userProfilesTable).where(eq(userProfilesTable.userId, userId));
    if (profile) return;
  }
  throw new Error("Unable to create the account profile for this Game Night.");
}

async function gameNightForMember(gameNightId: string, userId: string) {
  if (!isUuid(gameNightId)) return { night: null, member: false };
  const [night] = await db.select().from(gameNightsTable).where(eq(gameNightsTable.id, gameNightId));
  if (!night) return { night: null, member: false };
  const [member] = await db.select({ userId: gnMembersTable.userId }).from(gnMembersTable).where(and(
    eq(gnMembersTable.gameNightId, gameNightId),
    eq(gnMembersTable.userId, userId),
  ));
  return { night, member: Boolean(member) };
}

async function requireHost(req: Request, res: Response, gameNightId: string): Promise<string | null> {
  const userId = requireUser(req, res);
  if (!userId) return null;
  const { night, member } = await gameNightForMember(gameNightId, userId);
  if (!night || !member) {
    res.status(404).json({ error: "Game Night not found." });
    return null;
  }
  if (night.hostUserId !== userId) {
    res.status(403).json({ error: "Only this Game Night's Host can make that change." });
    return null;
  }
  return userId;
}

async function requireMember(req: Request, res: Response, gameNightId: string): Promise<string | null> {
  const userId = requireUser(req, res);
  if (!userId) return null;
  const { night, member } = await gameNightForMember(gameNightId, userId);
  if (!night || !member) {
    res.status(404).json({ error: "Game Night not found." });
    return null;
  }
  return userId;
}

async function sessionsForGameNight(gameNightId: string): Promise<GameNightSession[]> {
  const rows = await db.select({
    session: gameSessionsTable,
    gameNightId: gameLogContextTable.gameNightId,
    gameNightEventId: gameLogContextTable.gameNightEventId,
    playedAt: gameLogContextTable.playedAt,
  }).from(gameSessionsTable)
    .innerJoin(gameLogContextTable, eq(gameLogContextTable.gameSessionId, gameSessionsTable.id))
    .where(and(
      eq(gameLogContextTable.gameNightId, gameNightId),
      eq(gameSessionsTable.status, "complete"),
    ))
    .orderBy(desc(gameLogContextTable.playedAt));
  return rows.map(({ session, ...context }) => ({ ...session, ...context }));
}

function sessionResponse(session: GameNightSession, titles: Record<string, string>) {
  const slug = session.gameSlug;
  return {
    id: session.id,
    gameNightId: session.gameNightId,
    gameNightEventId: session.gameNightEventId,
    gameSlug: slug,
    title: slug ? titles[slug] ?? slug : null,
    status: session.status,
    scorekeeperModeId: session.scorekeeperModeId,
    startedAt: session.startedAt,
    finishedAt: session.finishedAt,
    playedAt: session.playedAt,
    players: session.players,
  };
}

function familyLeaderboardEntries(
  sessions: Array<{ id: string; players: Array<{ familyMemberId?: string | null; score: number | null; isWinner?: boolean }>; scoreDirection: string; finishedAt: Date | null; startedAt: Date }>,
  profiles: Array<{ id: string; name: string; gameNightId: string | null }>,
  nightNames: Map<string, string>,
  sessionGameNights?: Map<string, string>,
) {
  const lowestWins = sessions[0]?.scoreDirection === "lowest";
  const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
  const records = new Map<string, Array<{ won: boolean; score: number | null; playedAt: Date }>>();
  for (const session of sessions) {
    const scores = session.players.map((player) => player.score).filter((score): score is number => typeof score === "number");
    const winningScore = scores.length
      ? session.scoreDirection === "lowest" ? Math.min(...scores) : Math.max(...scores)
      : null;
    for (const player of session.players) {
      if (!player.familyMemberId || !profileMap.has(player.familyMemberId)) continue;
      const profile = profileMap.get(player.familyMemberId)!;
      if (sessionGameNights && profile.gameNightId !== sessionGameNights.get(session.id)) continue;
      const entries = records.get(player.familyMemberId) || [];
      entries.push({
        won: player.isWinner ?? (winningScore !== null && player.score === winningScore),
        score: player.score,
        playedAt: session.finishedAt ?? session.startedAt,
      });
      records.set(player.familyMemberId, entries);
    }
  }
  return [...records.entries()].map(([id, entries]) => {
    const profile = profileMap.get(id)!;
    const ordered = entries.sort((left, right) => left.playedAt.getTime() - right.playedAt.getTime());
    let winStreak = 0;
    for (let index = ordered.length - 1; index >= 0 && ordered[index].won; index -= 1) winStreak += 1;
    const wins = ordered.filter((entry) => entry.won).length;
    const scores = ordered.map((entry) => entry.score).filter((score): score is number => typeof score === "number");
    return {
      id,
      name: profile.name,
      gameNightName: profile.gameNightId ? nightNames.get(profile.gameNightId) ?? "Game Night" : "Game Night",
      gamesPlayed: ordered.length,
      wins,
      winStreak,
      bestScore: scores.length ? lowestWins ? Math.min(...scores) : Math.max(...scores) : null,
      badges: [
        ...(winStreak >= 3 ? ["Reigning Champ"] : []),
        ...(ordered.length >= 3 && wins / ordered.length < 0.3 ? ["Underdog"] : []),
      ],
    };
  }).sort((left, right) => right.wins - left.wins || right.winStreak - left.winStreak || right.gamesPlayed - left.gamesPlayed).slice(0, 20);
}

router.get("/game-nights", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  await ensureUserProfile(userId);
  const memberships = await db.select({
    id: gameNightsTable.id,
    name: gameNightsTable.name,
    joinCode: gameNightsTable.joinCode,
    hostUserId: gameNightsTable.hostUserId,
    joinedAt: gnMembersTable.joinedAt,
  }).from(gnMembersTable)
    .innerJoin(gameNightsTable, eq(gnMembersTable.gameNightId, gameNightsTable.id))
    .where(eq(gnMembersTable.userId, userId))
    .orderBy(desc(gnMembersTable.joinedAt));
  const [active] = await db.select({ gameNightId: activeGameNightTable.gameNightId })
    .from(activeGameNightTable).where(eq(activeGameNightTable.userId, userId));
  res.json({ gameNights: memberships.map((night) => ({
    ...night,
    role: night.hostUserId === userId ? "host" : "member",
    isActive: active?.gameNightId === night.id,
  })) });
});

router.post("/game-nights", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  if (!name || name.length > 80) {
    res.status(400).json({ error: "Enter a Game Night name up to 80 characters." });
    return;
  }
  await ensureUserProfile(userId);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const joinCode = newJoinCode();
    const created = await db.transaction(async (tx) => {
      const [night] = await tx.insert(gameNightsTable).values({ name, joinCode, hostUserId: userId })
        .onConflictDoNothing({ target: gameNightsTable.joinCode })
        .returning();
      if (!night) return null;
      await tx.insert(gnMembersTable).values({ gameNightId: night.id, userId, role: "host" });
      await tx.insert(activeGameNightTable).values({ userId, gameNightId: night.id })
        .onConflictDoUpdate({ target: activeGameNightTable.userId, set: { gameNightId: night.id, updatedAt: new Date() } });
      return night;
    });
    if (created) {
      res.status(201).json({ ...created, role: "host" });
      return;
    }
  }
  res.status(503).json({ error: "Could not generate a unique join code. Please try again." });
});

router.post("/game-nights/join", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const joinCode = typeof req.body?.joinCode === "string" ? req.body.joinCode.trim().toUpperCase() : "";
  if (!/^[A-Z]{4}$/.test(joinCode)) {
    res.status(400).json({ error: "Enter a four-letter join code." });
    return;
  }
  await ensureUserProfile(userId);
  const [night] = await db.select().from(gameNightsTable).where(eq(gameNightsTable.joinCode, joinCode));
  if (!night) {
    res.status(404).json({ error: "No Game Night matches that code." });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.insert(gnMembersTable).values({ gameNightId: night.id, userId })
      .onConflictDoNothing();
    await tx.insert(activeGameNightTable).values({ userId, gameNightId: night.id })
      .onConflictDoUpdate({ target: activeGameNightTable.userId, set: { gameNightId: night.id, updatedAt: new Date() } });
  });
  res.json({ ...night, role: night.hostUserId === userId ? "host" : "member" });
});

router.put("/game-nights/:gameNightId/active", async (req, res): Promise<void> => {
  const userId = requireUser(req, res);
  if (!userId) return;
  const { night, member } = await gameNightForMember(req.params.gameNightId, userId);
  if (!night || !member) {
    res.status(404).json({ error: "Game Night not found." });
    return;
  }
  await db.insert(activeGameNightTable).values({ userId, gameNightId: night.id })
    .onConflictDoUpdate({ target: activeGameNightTable.userId, set: { gameNightId: night.id, updatedAt: new Date() } });
  res.json({ ...night, role: night.hostUserId === userId ? "host" : "member" });
});

router.get("/game-nights/:gameNightId", async (req, res): Promise<void> => {
  const userId = await requireMember(req, res, req.params.gameNightId);
  if (!userId) return;
  const [night] = await db.select().from(gameNightsTable).where(eq(gameNightsTable.id, req.params.gameNightId));
  const profiles = await db.select().from(familyMembersTable).where(and(
    eq(familyMembersTable.gameNightId, req.params.gameNightId),
  ));
  const localGames = await db.select().from(localGamesTable).where(eq(localGamesTable.gameNightId, req.params.gameNightId));
  const rules = await db.select().from(familyHouseRulesTable).where(eq(familyHouseRulesTable.gameNightId, req.params.gameNightId));
  const variations = await db.select().from(gameVariationsTable).where(eq(gameVariationsTable.gameNightId, req.params.gameNightId));
  const inventory = await db.select().from(gnInventoryItemsTable).where(eq(gnInventoryItemsTable.gameNightId, req.params.gameNightId));
  res.json({ ...night, role: night?.hostUserId === userId ? "host" : "member", familyProfiles: profiles, localGames, houseRules: rules, variations, inventory });
});

router.post("/game-nights/:gameNightId/family-profiles", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  const parsed = createFamilyProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter a Family Profile name up to 32 characters." });
    return;
  }
  const [profile] = await db.insert(familyMembersTable).values({
    ownerUserId: userId,
    gameNightId: req.params.gameNightId,
    name: parsed.data.name,
    color: parsed.data.color ?? null,
    avatar: parsed.data.avatar || null,
  }).returning();
  res.status(201).json(profile);
});

router.patch("/game-nights/:gameNightId/family-profiles/:profileId", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  if (!isUuid(req.params.profileId)) {
    res.status(404).json({ error: "Family Profile not found." });
    return;
  }
  const parsed = updateFamilyProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide valid profile fields to update." });
    return;
  }
  const update: { name?: string; color?: string | null; avatar?: string | null; isActive?: boolean; updatedAt: Date } = {
    updatedAt: new Date(),
    ...parsed.data,
  };
  if (parsed.data.avatar !== undefined) update.avatar = parsed.data.avatar || null;
  const [profile] = await db.update(familyMembersTable).set(update).where(and(
    eq(familyMembersTable.id, req.params.profileId),
    eq(familyMembersTable.gameNightId, req.params.gameNightId),
  )).returning();
  if (!profile) {
    res.status(404).json({ error: "Family Profile not found." });
    return;
  }
  res.json(profile);
});

router.put("/game-nights/:gameNightId/house-rules/:gameSlug", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  if (typeof req.body?.rules !== "string") {
    res.status(400).json({ error: "Provide House Rules as text." });
    return;
  }
  const rules = req.body.rules.trim();
  if (rules.length > 10000) {
    res.status(400).json({ error: "House Rules must be 10,000 characters or fewer." });
    return;
  }
  if (!rules) {
    await db.delete(familyHouseRulesTable).where(and(
      eq(familyHouseRulesTable.gameNightId, req.params.gameNightId),
      eq(familyHouseRulesTable.gameSlug, req.params.gameSlug),
    ));
    res.status(204).end();
    return;
  }
  const catalog = await loadCatalogState();
  if (!catalog.games.some((game) => game.slug === req.params.gameSlug)) {
    res.status(404).json({ error: "Official game not found." });
    return;
  }
  const [rule] = await db.insert(familyHouseRulesTable).values({
    gameNightId: req.params.gameNightId,
    gameSlug: req.params.gameSlug,
    rules,
    updatedByUserId: userId,
  }).onConflictDoUpdate({
    target: [familyHouseRulesTable.gameNightId, familyHouseRulesTable.gameSlug],
    set: { rules, updatedByUserId: userId, updatedAt: new Date() },
  }).returning();
  res.json(rule);
});

router.post("/game-nights/:gameNightId/local-games", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  const parsed = createLocalGameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide a game title and at least one valid scorekeeper mode." });
    return;
  }
  const { title } = parsed.data;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150) || "local-game";
  const [game] = await db.insert(localGamesTable).values({
    gameNightId: req.params.gameNightId,
    slug,
    title,
    description: parsed.data.description ?? "",
    players: parsed.data.players ?? "",
    duration: parsed.data.duration ?? "",
    rules: parsed.data.rules ?? [],
    scorekeeperModes: parsed.data.scorekeeperModes,
    createdByUserId: userId,
  }).onConflictDoNothing().returning();
  if (!game) {
    res.status(409).json({ error: "A Local Game with that name already exists in this Game Night." });
    return;
  }
  res.status(201).json(game);
});

router.patch("/game-nights/:gameNightId/local-games/:localGameId", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  if (!isUuid(req.params.localGameId)) {
    res.status(404).json({ error: "Local Game not found." });
    return;
  }
  const parsed = updateLocalGameSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Provide at least one valid Local Game field to update." });
    return;
  }
  const update: {
    title?: string;
    description?: string;
    players?: string;
    duration?: string;
    rules?: string[];
    scorekeeperModes?: LocalScorekeeperMode[];
    updatedAt: Date;
  } = { updatedAt: new Date(), ...parsed.data };
  const [game] = await db.update(localGamesTable).set(update).where(and(
    eq(localGamesTable.id, req.params.localGameId),
    eq(localGamesTable.gameNightId, req.params.gameNightId),
  )).returning();
  if (!game) {
    res.status(404).json({ error: "Local Game not found." });
    return;
  }
  res.json(game);
});

router.delete("/game-nights/:gameNightId/local-games/:localGameId", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  if (!isUuid(req.params.localGameId)) {
    res.status(404).json({ error: "Local Game not found." });
    return;
  }
  const [deleted] = await db.delete(localGamesTable).where(and(
    eq(localGamesTable.id, req.params.localGameId),
    eq(localGamesTable.gameNightId, req.params.gameNightId),
  )).returning({ id: localGamesTable.id });
  if (!deleted) {
    res.status(404).json({ error: "Local Game not found." });
    return;
  }
  res.status(204).end();
});

router.post("/game-nights/:gameNightId/variations", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const gameSlug = typeof req.body?.gameSlug === "string" ? req.body.gameSlug.trim() || null : null;
  const localGameId = typeof req.body?.localGameId === "string" ? req.body.localGameId.trim() || null : null;
  if (!name || name.length > 80 || Boolean(gameSlug) === Boolean(localGameId)) {
    res.status(400).json({ error: "Choose one game and enter a variation name up to 80 characters." });
    return;
  }
  if (gameSlug) {
    const catalog = await loadCatalogState();
    if (!catalog.games.some((game) => game.slug === gameSlug)) {
      res.status(404).json({ error: "Official game not found." });
      return;
    }
  } else {
    if (!isUuid(localGameId)) {
      res.status(404).json({ error: "Local Game not found." });
      return;
    }
    const [game] = await db.select({ id: localGamesTable.id }).from(localGamesTable).where(and(
      eq(localGamesTable.id, localGameId!),
      eq(localGamesTable.gameNightId, req.params.gameNightId),
    ));
    if (!game) {
      res.status(404).json({ error: "Local Game not found." });
      return;
    }
  }
  const [variation] = await db.insert(gameVariationsTable).values({
    gameNightId: req.params.gameNightId,
    gameSlug,
    localGameId,
    name,
    createdByUserId: userId,
  }).onConflictDoNothing().returning();
  if (!variation) {
    res.status(409).json({ error: "That variation already exists." });
    return;
  }
  res.status(201).json(variation);
});

router.get("/game-nights/:gameNightId/history", async (req, res): Promise<void> => {
  const userId = await requireMember(req, res, req.params.gameNightId);
  if (!userId) return;
  const events = await db.select().from(gameNightEventsTable)
    .where(eq(gameNightEventsTable.gameNightId, req.params.gameNightId))
    .orderBy(desc(gameNightEventsTable.playedAt));
  const sessions = await sessionsForGameNight(req.params.gameNightId);
  const titles = await loadCatalogState();
  const gameTitles = Object.fromEntries(titles.games.map((game) => [game.slug, game.title]));
  const gameLogs = sessions.map((session) => sessionResponse(session, gameTitles));
  res.json({ events, gameLogs });
});

router.get("/game-nights/:gameNightId/games/:gameSlug/leaderboard", async (req, res): Promise<void> => {
  const userId = await requireMember(req, res, req.params.gameNightId);
  if (!userId) return;
  const modeId = typeof req.query.modeId === "string" ? req.query.modeId : "";
  if (!modeId) {
    res.status(400).json({ error: "Choose a scorekeeper mode." });
    return;
  }
  const catalog = await loadCatalogState();
  const game = catalog.games.find((candidate) => candidate.slug === req.params.gameSlug);
  if (!game?.scorekeeperModes?.some((mode) => mode.id === modeId)) {
    res.status(404).json({ error: "Game or scorekeeper mode not found." });
    return;
  }
  const sessions = await db.select({ session: gameSessionsTable })
    .from(gameSessionsTable)
    .innerJoin(gameLogContextTable, eq(gameLogContextTable.gameSessionId, gameSessionsTable.id))
    .where(and(
      eq(gameLogContextTable.gameNightId, req.params.gameNightId),
      eq(gameSessionsTable.gameSlug, req.params.gameSlug),
      eq(gameSessionsTable.scorekeeperModeId, modeId),
      eq(gameSessionsTable.status, "complete"),
    ));
  const gameSessionRows = sessions.map(({ session }) => session);
  const profileIds = [...new Set(gameSessionRows.flatMap((session) => session.players
    .map((player) => player.familyMemberId).filter((id): id is string => Boolean(id))))];
  const profiles = profileIds.length
    ? await db.select({ id: familyMembersTable.id, name: familyMembersTable.name, gameNightId: familyMembersTable.gameNightId })
      .from(familyMembersTable).where(and(
        eq(familyMembersTable.gameNightId, req.params.gameNightId),
        inArray(familyMembersTable.id, profileIds),
      ))
    : [];
  const [night] = await db.select({ id: gameNightsTable.id, name: gameNightsTable.name })
    .from(gameNightsTable).where(eq(gameNightsTable.id, req.params.gameNightId));
  if (!night) {
    res.status(404).json({ error: "Game Night not found." });
    return;
  }
  res.json({ entries: familyLeaderboardEntries(gameSessionRows, profiles, new Map([[night.id, night.name]])) });
});

router.get("/games/:gameSlug/family-leaderboard", async (req, res): Promise<void> => {
  const modeId = typeof req.query.modeId === "string" ? req.query.modeId : "";
  if (!modeId) {
    res.status(400).json({ error: "Choose a scorekeeper mode." });
    return;
  }
  const catalog = await loadCatalogState();
  const game = catalog.games.find((candidate) => candidate.slug === req.params.gameSlug);
  if (!game?.scorekeeperModes?.some((mode) => mode.id === modeId)) {
    res.status(404).json({ error: "Game or scorekeeper mode not found." });
    return;
  }
  const rows = await db.select({
    session: gameSessionsTable,
    gameNightId: gameLogContextTable.gameNightId,
  }).from(gameSessionsTable)
    .innerJoin(gameLogContextTable, eq(gameLogContextTable.gameSessionId, gameSessionsTable.id))
    .where(and(
      eq(gameSessionsTable.gameSlug, req.params.gameSlug),
      eq(gameSessionsTable.scorekeeperModeId, modeId),
      eq(gameSessionsTable.status, "complete"),
    ));
  const sessions = rows.map(({ session }) => session);
  const profileIds = [...new Set(sessions.flatMap((session) => session.players
    .map((player) => player.familyMemberId).filter((id): id is string => Boolean(id))))];
  if (!profileIds.length) {
    res.json({ entries: [] });
    return;
  }
  const profiles = await db.select({
    id: familyMembersTable.id,
    name: familyMembersTable.name,
    gameNightId: familyMembersTable.gameNightId,
  }).from(familyMembersTable).where(inArray(familyMembersTable.id, profileIds));
  const nightIds = [...new Set(profiles.map((profile) => profile.gameNightId).filter((id): id is string => Boolean(id)))];
  const nights = nightIds.length
    ? await db.select({ id: gameNightsTable.id, name: gameNightsTable.name })
      .from(gameNightsTable).where(inArray(gameNightsTable.id, nightIds))
    : [];
  const sessionGameNights = new Map(rows.map(({ session, gameNightId }) => [session.id, gameNightId]));
  res.json({ entries: familyLeaderboardEntries(
    sessions,
    profiles,
    new Map(nights.map((night) => [night.id, night.name])),
    sessionGameNights,
  ) });
});

router.get("/game-nights/:gameNightId/inventory", async (req, res): Promise<void> => {
  const userId = await requireMember(req, res, req.params.gameNightId);
  if (!userId) return;
  const entries = await db.select().from(gnInventoryItemsTable).where(and(
    eq(gnInventoryItemsTable.gameNightId, req.params.gameNightId),
    eq(gnInventoryItemsTable.isOwned, true),
    gt(gnInventoryItemsTable.quantity, 0),
  ));
  const catalog = await loadCatalogState();
  res.json({
    items: entries.flatMap((entry) => {
      const item = catalog.inventory[entry.gameSlug]?.find((candidate) => candidate.id === entry.catalogItemId);
      return item ? [{ ...entry, item }] : [];
    }),
  });
});

router.put("/game-nights/:gameNightId/inventory/:gameSlug/:catalogItemId", async (req, res): Promise<void> => {
  const userId = await requireHost(req, res, req.params.gameNightId);
  if (!userId) return;
  const quantityInput = req.body?.quantity;
  const ownedInput = req.body?.isOwned;
  if (quantityInput !== undefined && (!Number.isSafeInteger(quantityInput) || quantityInput < 0 || quantityInput > 10000)) {
    res.status(400).json({ error: "Quantity must be a whole number between 0 and 10,000." });
    return;
  }
  if (ownedInput !== undefined && typeof ownedInput !== "boolean") {
    res.status(400).json({ error: "Owned state must be true or false." });
    return;
  }
  if (quantityInput === 0 && ownedInput !== false) {
    res.status(400).json({ error: "An owned item must have a quantity greater than zero." });
    return;
  }
  const { gameSlug, catalogItemId } = req.params;
  const catalog = await loadCatalogState();
  const item = catalog.inventory[gameSlug]?.find((entry) => entry.id === catalogItemId);
  if (!item) {
    res.status(404).json({ error: "Global Inventory Bank item not found." });
    return;
  }
  const quantity = quantityInput ?? 1;
  const isOwned = ownedInput ?? true;
  const [record] = await db.insert(gnInventoryItemsTable).values({
    gameNightId: req.params.gameNightId,
    gameSlug,
    catalogItemId,
    quantity,
    isOwned,
    updatedByUserId: userId,
  }).onConflictDoUpdate({
    target: [gnInventoryItemsTable.gameNightId, gnInventoryItemsTable.gameSlug, gnInventoryItemsTable.catalogItemId],
    set: { quantity, isOwned, updatedByUserId: userId, updatedAt: new Date() },
  }).returning();
  res.json({ ...record, item });
});

export default router;
