import { normalizeCatalog, type CatalogState } from "../data/catalog";
import type {
  CatalogBackup,
  FamilyMember,
  FamilyMemberHistory,
  FamilyMemberInput,
  FamilyMemberUpdate,
  FavoriteResponse,
  GameSession,
  GameSessionFinish,
  GameSessionInput,
  GameSessionList,
  GameSessionUpdate,
  HistoricalGameInput,
  Leaderboard,
  LeaderboardEntry,
  ProfileAvatarUpdate,
  ProfileBackup,
  ProfileSummary,
  ProfileUpdate,
} from "@workspace/api-client-react";
import { readStoredCatalog, writeStoredCatalog } from "./catalog-storage";
import { getSupabaseClient } from "./supabase";
import type { Game, ScorekeeperMode } from "../data/games";

const STORAGE_KEY = "game-night-static-data-v1";
const PROFILE_GAMES_QUERY_KEY = ["profile-games"];
let activeAccountId = "anonymous";

type StoredSessionPlayer = GameSession["players"][number] & {
  scorecard?: Record<string, number | null>;
};

export type StoredGameSession = Omit<GameSession, "players"> & {
  players: StoredSessionPlayer[];
  scorecardFields?: NonNullable<ScorekeeperMode["scorecardFields"]>;
  scoreIncrements?: number[];
  allowNegativeScores?: boolean;
};

export function setStaticAccountId(accountId: string): void {
  activeAccountId = accountId || "anonymous";
}

function dataStorageKey(): string {
  return `${STORAGE_KEY}:${encodeURIComponent(activeAccountId)}`;
}

type StaticData = {
  accountId: string;
  username: string;
  avatarPath: string | null;
  favorites: string[];
  familyMembers: FamilyMember[];
  games: StoredGameSession[];
  adminUnlocked: boolean;
};

function createEmptyData(): StaticData {
  return {
    accountId: createId(),
    username: "Player",
    avatarPath: null,
    favorites: [],
    familyMembers: [],
    games: [],
    adminUnlocked: false,
  };
}

function createId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function readData(): StaticData {
  const key = dataStorageKey();
  const serialized = window.localStorage.getItem(key);
  if (!serialized) {
    const empty = createEmptyData();
    writeData(empty);
    return empty;
  }
  try {
    const stored = JSON.parse(serialized) as Partial<StaticData>;
    return {
      ...createEmptyData(),
      ...stored,
      favorites: Array.isArray(stored.favorites) ? stored.favorites : [],
      familyMembers: Array.isArray(stored.familyMembers)
        ? stored.familyMembers
        : [],
      games: Array.isArray(stored.games) ? stored.games : [],
      adminUnlocked: stored.adminUnlocked === true,
    };
  } catch (error) {
    console.error("Saved browser profile could not be read.", error);
    throw new Error(
      "Saved browser profile is invalid. Export or clear this browser data to continue.",
    );
  }
}

function writeData(data: StaticData): void {
  try {
    window.localStorage.setItem(dataStorageKey(), JSON.stringify(data));
  } catch (error) {
    throw new Error("Changes could not be saved in this browser.", {
      cause: error,
    });
  }
}

function updateData(change: (data: StaticData) => StaticData): StaticData {
  const next = change(readData());
  writeData(next);
  return next;
}

function allGames(): StoredGameSession[] {
  return readData()
    .games.slice()
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
}

function getMode(gameSlug: string, modeId: string, gameOverride?: Game) {
  const game =
    gameOverride?.slug === gameSlug
      ? gameOverride
      : readStoredCatalog().games.find((item) => item.slug === gameSlug);
  const modes = game?.scorekeeperModes?.length
    ? game.scorekeeperModes
    : [
        {
          id: "points",
          name: "Points game",
          strategy: "points" as const,
          direction: "highest" as const,
        },
      ];
  return modes.find((mode) => mode.id === modeId) || modes[0];
}

function summarize(
  players: GameSession["players"],
  strategy: GameSession["strategy"],
  direction: GameSession["scoreDirection"],
  targetScore: number | null,
) {
  const winner =
    strategy === "winner"
      ? players.find((player) => player.isWinner)
      : targetScore !== null
        ? players.find((player) => player.score !== null && player.score >= targetScore)
      : players.reduce<GameSession["players"][number] | undefined>(
          (best, player) => {
            if (player.score === null) return best;
            if (!best || best.score === null) return player;
            return direction === "lowest"
              ? player.score < best.score
                ? player
                : best
              : player.score > best.score
                ? player
                : best;
          },
          undefined,
        );
  return {
    winnerName: winner?.name || null,
    won: Boolean(winner?.isYou),
    score: strategy === "winner" ? null : (winner?.score ?? null),
  };
}

type SessionInput = {
  modeId: string;
  variation?: string | null;
  note?: string | null;
  playedAt?: string;
  players: Array<{
    name: string;
    score?: number | null;
    isYou: boolean;
    familyMemberId?: string | null;
    isWinner?: boolean;
    scorecard?: Record<string, number | null>;
  }>;
};

function createSession(
  gameSlug: string,
  input: SessionInput,
  source: GameSession["source"],
  status: GameSession["status"],
  existingId?: string,
  gameOverride?: Game,
  modeOverride?: ScorekeeperMode,
): StoredGameSession {
  const mode =
    modeOverride?.id === input.modeId
      ? modeOverride
      : getMode(gameSlug, input.modeId, gameOverride);
  const strategy = mode.strategy;
  const scoreDirection =
    strategy === "points" ? mode.direction || "highest" : null;
  const targetScore =
    strategy === "points" &&
    typeof mode.targetScore === "number" &&
    Number.isSafeInteger(mode.targetScore) &&
    mode.targetScore > 0
      ? mode.targetScore
      : null;
  const players = input.players.map((player) => ({
    name: player.name,
    score: strategy === "winner"
      ? null
      : mode.scorecardFields?.length
        ? Object.values(player.scorecard || {}).reduce<number>((sum, score) => sum + (score ?? 0), 0)
        : (player.score ?? 0),
    ...(mode.scorecardFields?.length
      ? {
          scorecard: Object.fromEntries(
            mode.scorecardFields.map((field) => [
              field.id,
              player.scorecard?.[field.id] ?? null,
            ]),
          ),
        }
      : {}),
    isYou: player.isYou,
    familyMemberId: player.familyMemberId || null,
    isWinner:
      strategy === "winner"
        ? player.isWinner === true
        : targetScore !== null
          ? (player.score ?? 0) >= targetScore
        : player.score !== null &&
          player.score !== undefined &&
          player.score ===
            (scoreDirection === "lowest"
              ? Math.min(...input.players.map((item) => item.score ?? 0))
              : Math.max(...input.players.map((item) => item.score ?? 0))),
  }));
  const playedAt = input.playedAt || new Date().toISOString();
  const finishedAt = status === "complete" ? playedAt : null;
  const result = summarize(players, strategy, scoreDirection, targetScore);
  const game =
    gameOverride?.slug === gameSlug
      ? gameOverride
      : readStoredCatalog().games.find((item) => item.slug === gameSlug);
  return {
    id: existingId || createId(),
    gameSlug,
    gameTitle: game?.title || gameSlug,
    players,
    ...result,
    status,
    startedAt: playedAt,
    finishedAt,
    modeId: mode.id,
    modeName: mode.name,
    strategy,
    targetScore,
    scoreDirection,
    variation: input.variation || null,
    note: input.note || null,
    source,
    playedAt,
    ...(mode.scorecardFields?.length
      ? { scorecardFields: mode.scorecardFields }
      : {}),
    ...(mode.scoreIncrements?.length
      ? { scoreIncrements: mode.scoreIncrements }
      : {}),
    ...(mode.allowNegativeScores !== undefined
      ? { allowNegativeScores: mode.allowNegativeScores }
      : {}),
  };
}

function statsFor(
  games: GameSession[],
  familyMemberId?: string,
): ProfileSummary["stats"] {
  const players = games
    .map((game) => ({
      game,
      player: game.players.find((item) =>
        familyMemberId ? item.familyMemberId === familyMemberId : item.isYou,
      ),
    }))
    .filter((entry) => entry.player);
  return {
    gamesPlayed: players.length,
    wins: players.filter(({ game, player }) =>
      familyMemberId ? player?.isWinner : game.won,
    ).length,
    highScore: players.reduce(
      (highest, { player }) => Math.max(highest, player?.score || 0),
      0,
    ),
  };
}

function profileSummary(data = readData()): ProfileSummary {
  const games = data.games
    .filter((game) => game.status === "complete")
    .sort((a, b) => b.playedAt.localeCompare(a.playedAt));
  return {
    username: data.username,
    avatarPath: data.avatarPath,
    favorites: data.favorites,
    stats: statsFor(games),
    recentGames: games.slice(0, 10),
    bestGames: games
      .slice()
      .sort((a, b) => (b.score || 0) - (a.score || 0))
      .slice(0, 10),
    familyMembers: data.familyMembers,
  };
}

export async function getProfile(accountId?: string): Promise<ProfileSummary> {
  if (accountId) setStaticAccountId(accountId);
  const localData = readData();
  if (activeAccountId === "anonymous") return profileSummary(localData);

  const client = getSupabaseClient();
  if (!client) return profileSummary(localData);

  const readRemoteUsername = () =>
    client
      .from("user_profiles")
      .select("username")
      .eq("user_id", activeAccountId)
      .maybeSingle();
  const { data: existing, error: readError } = await readRemoteUsername();
  if (readError) {
    throw new Error(
      "Username sync could not be loaded from Supabase. Check the user_profiles migration and RLS policies.",
      { cause: readError },
    );
  }
  if (existing) {
    return profileSummary({ ...localData, username: existing.username });
  }

  const { data: created, error: createError } = await client
    .from("user_profiles")
    .insert({ user_id: activeAccountId, username: localData.username })
    .select("username")
    .single();
  if (!createError && created) {
    return profileSummary({ ...localData, username: created.username });
  }
  if (createError?.code === "23505") {
    const { data: concurrent, error: retryError } = await readRemoteUsername();
    if (!retryError && concurrent) {
      return profileSummary({ ...localData, username: concurrent.username });
    }
    if (retryError) {
      throw new Error("Username sync could not be reloaded from Supabase.", {
        cause: retryError,
      });
    }
  }
  throw new Error(
    "Username sync could not be initialized in Supabase. Check the user_profiles migration and RLS policies.",
    { cause: createError },
  );
}

export async function updateProfile(
  input: ProfileUpdate,
  accountId?: string,
): Promise<ProfileSummary> {
  if (accountId) setStaticAccountId(accountId);
  const username = input.username.trim();
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username))
    throw new Error("Use 3–20 letters, numbers, or underscores.");
  const client = activeAccountId !== "anonymous" ? getSupabaseClient() : null;
  if (client) {
    const { error } = await client.from("user_profiles").upsert(
      {
        user_id: activeAccountId,
        username,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) {
      throw new Error(
        "Username could not be saved to Supabase. Check the user_profiles migration and RLS policies.",
        { cause: error },
      );
    }
  }
  return profileSummary(updateData((data) => ({ ...data, username })));
}

export async function updateProfileAvatar(
  input: ProfileAvatarUpdate,
): Promise<ProfileSummary> {
  return profileSummary(
    updateData((data) => ({ ...data, avatarPath: input.avatarPath })),
  );
}

export async function setGameFavorite(
  gameSlug: string,
  input: { favorited: boolean },
): Promise<FavoriteResponse> {
  updateData((data) => ({
    ...data,
    favorites: input.favorited
      ? Array.from(new Set([...data.favorites, gameSlug]))
      : data.favorites.filter((slug) => slug !== gameSlug),
  }));
  return { gameSlug, favorited: input.favorited };
}

export async function getCatalogAdminStatus(): Promise<{ unlocked: boolean }> {
  return { unlocked: readData().adminUnlocked };
}

export async function unlockCatalogAdmin(input: {
  password: string;
}): Promise<{ unlocked: boolean }> {
  if (!input.password.trim())
    throw new Error("Enter a password to unlock the local admin panel.");
  updateData((data) => ({ ...data, adminUnlocked: true }));
  return { unlocked: true };
}

export async function readImageFile(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (file.size > 8 * 1024 * 1024)
    throw new Error("Images must be 8 MB or smaller.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("The image could not be read."));
    reader.onerror = () => reject(new Error("The image could not be read."));
    reader.readAsDataURL(file);
  });
}

export async function exportCatalogBackup(): Promise<CatalogBackup> {
  return {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    catalog: readStoredCatalog(),
  };
}

export async function restoreCatalogBackup(
  backup: CatalogBackup,
): Promise<CatalogState> {
  if (backup.schemaVersion !== 1 || !backup.catalog)
    throw new Error("Choose a valid catalog backup.");
  const catalog = normalizeCatalog(backup.catalog);
  writeStoredCatalog(catalog);
  return catalog;
}

export async function createFamilyMember(
  input: FamilyMemberInput,
): Promise<FamilyMember> {
  const name = input.name.trim();
  if (!name || name.length > 32)
    throw new Error("Enter a name between 1 and 32 characters.");
  const member: FamilyMember = {
    id: createId(),
    name,
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  updateData((data) => ({
    ...data,
    familyMembers: [...data.familyMembers, member],
  }));
  return member;
}

export async function updateFamilyMember(
  id: string,
  input: FamilyMemberUpdate,
): Promise<FamilyMember> {
  let updated: FamilyMember | undefined;
  updateData((data) => ({
    ...data,
    familyMembers: data.familyMembers.map((member) => {
      if (member.id !== id) return member;
      updated = {
        ...member,
        ...input,
        name: input.name?.trim() || member.name,
      };
      return updated;
    }),
  }));
  if (!updated) throw new Error("Family profile was not found.");
  return updated;
}

export async function getFamilyMemberHistory(
  id: string,
): Promise<FamilyMemberHistory> {
  const data = readData();
  const member = data.familyMembers.find((item) => item.id === id);
  if (!member) throw new Error("Family profile was not found.");
  const games = data.games.filter(
    (game) =>
      game.players.some((player) => player.familyMemberId === id) &&
      game.status === "complete",
  );
  return {
    id,
    name: member.name,
    isActive: member.isActive,
    stats: statsFor(games, id),
    recentGames: games
      .slice()
      .sort((a, b) => b.playedAt.localeCompare(a.playedAt))
      .slice(0, 10),
  };
}

export function getFamilyMemberHistoryQueryKey(id: string) {
  return ["family-member-history", id] as const;
}

export function getProfileQueryKey() {
  return ["profile"] as const;
}

export function getProfileGamesQueryKey() {
  return PROFILE_GAMES_QUERY_KEY;
}

export async function getProfileGames(): Promise<GameSessionList> {
  return { games: allGames() };
}

export async function createHistoricalGame(
  input: HistoricalGameInput,
): Promise<GameSession> {
  const session = createSession(
    input.gameSlug,
    input,
    "historical",
    "complete",
  );
  updateData((data) => ({ ...data, games: [session, ...data.games] }));
  return session;
}

export async function updateGameSession(
  id: string,
  input: GameSessionUpdate,
): Promise<GameSession> {
  let updated: GameSession | undefined;
  updateData((data) => ({
    ...data,
    games: data.games.map((game) => {
      if (game.id !== id) return game;
      updated = createSession(
        input.gameSlug,
        input,
        game.source,
        "complete",
        id,
      );
      return updated;
    }),
  }));
  if (!updated) throw new Error("Game history entry was not found.");
  return updated;
}

export async function deleteGameSession(id: string): Promise<void> {
  updateData((data) => ({
    ...data,
    games: data.games.filter((game) => game.id !== id),
  }));
}

export async function exportProfileBackup(): Promise<ProfileBackup> {
  const data = readData();
  return {
    schemaVersion: 1,
    accountId: data.accountId,
    createdAt: new Date().toISOString(),
    username: data.username,
    avatarPath: data.avatarPath,
    favorites: data.favorites,
    familyMembers: data.familyMembers,
    games: data.games,
  };
}

export async function restoreProfileBackup(
  backup: ProfileBackup,
): Promise<ProfileSummary> {
  const current = readData();
  if (backup.schemaVersion !== 1 || backup.accountId !== current.accountId) {
    throw new Error("This backup belongs to a different local profile.");
  }
  return profileSummary(
    updateData((data) => ({
      ...data,
      username: backup.username,
      avatarPath: backup.avatarPath,
      favorites: backup.favorites,
      familyMembers: backup.familyMembers,
      games: backup.games,
    })),
  );
}

export async function startGameSession(
  gameSlug: string,
  input: GameSessionInput,
  gameOverride?: Game,
): Promise<StoredGameSession> {
  const session = createSession(gameSlug, input, "live", "active", undefined, gameOverride);
  updateData((data) => ({ ...data, games: [session, ...data.games] }));
  return session;
}

export async function getGameSession(id: string): Promise<StoredGameSession> {
  const session = readData().games.find((game) => game.id === id);
  if (!session) throw new Error("Saved game was not found in this browser.");
  return session;
}

export async function updateActiveGameSession(
  id: string,
  input: Pick<StoredGameSession, "players" | "note">,
): Promise<StoredGameSession> {
  let updated: StoredGameSession | undefined;
  updateData((data) => ({
    ...data,
    games: data.games.map((game) => {
      if (game.id !== id) return game;
      if (game.status !== "active" || game.source !== "live") {
        throw new Error("Only an active live game can be updated.");
      }
      updated = { ...game, ...input };
      return updated;
    }),
  }));
  if (!updated) throw new Error("Saved live game was not found.");
  return updated;
}

export async function finishGameSession(
  id: string,
  input: GameSessionFinish & {
    players: Array<GameSessionFinish["players"][number] & {
      scorecard?: Record<string, number | null>;
    }>;
  },
): Promise<StoredGameSession> {
  let updated: StoredGameSession | undefined;
  updateData((data) => ({
    ...data,
    games: data.games.map((game) => {
      if (game.id !== id) return game;
      updated = createSession(
        game.gameSlug,
        {
          modeId: game.modeId,
          playedAt: new Date().toISOString(),
          variation: game.variation,
          note: input.note,
          players: input.players,
        },
        game.source,
        "complete",
        id,
        undefined,
        {
          id: game.modeId,
          name: game.modeName,
          strategy: game.strategy,
          ...(game.scoreDirection ? { direction: game.scoreDirection } : {}),
          ...(typeof game.targetScore === "number"
            ? { targetScore: game.targetScore }
            : {}),
          ...(game.scorecardFields?.length
            ? { scorecardFields: game.scorecardFields }
            : {}),
          ...(game.scoreIncrements?.length
            ? { scoreIncrements: game.scoreIncrements }
            : {}),
          ...(game.allowNegativeScores !== undefined
            ? { allowNegativeScores: game.allowNegativeScores }
            : {}),
        },
      );
      return updated;
    }),
  }));
  if (!updated) throw new Error("Saved game was not found in this browser.");
  return updated;
}

export async function getGameLeaderboard(
  gameSlug: string,
  modeId: string,
): Promise<Leaderboard> {
  const mode = getMode(gameSlug, modeId);
  const entries = readData()
    .games.filter(
      (game) =>
        game.gameSlug === gameSlug &&
        game.modeId === modeId &&
        game.status === "complete",
    )
    .flatMap((game) =>
      game.players.map(
        (player) =>
          ({
            id: player.familyMemberId || player.name,
            username: player.familyMemberId
              ? readData().familyMembers.find(
                  (member) => member.id === player.familyMemberId,
                )?.name || player.name
              : player.name,
            avatarPath: null,
            familyMemberId: player.familyMemberId,
            score: player.score,
            gamesPlayed: 1,
            wins: player.isWinner ? 1 : 0,
          }) satisfies LeaderboardEntry,
      ),
    )
    .sort((a, b) =>
      mode.strategy === "winner"
        ? b.wins - a.wins
        : mode.targetScore
          ? b.wins - a.wins || (b.score || 0) - (a.score || 0)
        : mode.direction === "lowest"
          ? (a.score || 0) - (b.score || 0)
          : (b.score || 0) - (a.score || 0),
    )
    .slice(0, 10);
  return {
    gameSlug,
    modeId,
    strategy: mode.strategy,
    scoreDirection:
      mode.strategy === "points" ? mode.direction || "highest" : null,
    entries,
  };
}
