<<<<<<< HEAD
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Game } from "../data/games";
import { useAppAuth } from "./AppAuthContext";
import {
  getSupabaseClient,
  isSupabaseConfigured,
  type FamilyProfileRow,
  type GameNightRow,
  type HouseRuleRow,
  type InventoryRow,
  type MatchLogRow,
  type MatchPlayerRow,
} from "../lib/supabase";

const LOCAL_NIGHTS_KEY = "game-night-shared-nights-v2";
const CURRENT_NIGHT_KEY = "game-night-current-v2";
const ACTIVE_PLAYERS_KEY = "game-night-active-players-v2";

export type GameNight = {
  id: string;
  name: string;
  joinCode: string;
  hostUserId: string;
  createdAt: string;
  role: "host" | "player";
};

export type FamilyProfile = {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
};

export type EnabledGame = {
  gameSlug: string;
  variations: string[];
};

export type FamilyRule = {
  id: string;
  title: string;
  body: string;
  gameSlug: string | null;
  createdAt: string;
};

export type LocalGame = {
  id: string;
  game: Game;
};

export type GameNightInventoryItem = {
  id: string;
  gameSlug: string;
  name: string;
  description: string;
  imageUrl: string | null;
};

export type GameNightPlayerResult = {
  name: string;
  familyProfileId: string | null;
  score: number | null;
  isWinner: boolean;
  isAccountHolder: boolean;
};

export type GameNightMatch = {
  id: string;
  gameSlug: string;
  gameTitle: string;
  modeId: string;
  modeName: string;
  strategy: "points" | "winner";
  scoreDirection: "highest" | "lowest" | null;
  variation: string | null;
  note: string | null;
  source: "live" | "offline";
  playedAt: string;
  players: GameNightPlayerResult[];
};

type GameNightWorkspace = {
  gameNights: GameNight[];
  currentNightId: string | null;
  familyProfiles: FamilyProfile[];
  enabledGames: EnabledGame[];
  houseRules: FamilyRule[];
  localGames: LocalGame[];
  inventory: GameNightInventoryItem[];
  timeline: GameNightMatch[];
  activePlayerIds: string[];
};

type MatchInput = Omit<GameNightMatch, "id"> & {
  gameNightId?: string;
  originSessionId?: string | null;
};

type LeaderboardEntry = {
  profileId: string;
  profileName: string;
  gameNightName: string;
  gamesPlayed: number;
  wins: number;
  score: number | null;
};

type GameNightContextValue = GameNightWorkspace & {
  isConfigured: boolean;
  isLoading: boolean;
  error: string;
  isHost: boolean;
  createGameNight: (name: string) => Promise<GameNight>;
  joinGameNight: (joinCode: string) => Promise<GameNight>;
  selectGameNight: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
  addFamilyProfile: (name: string) => Promise<FamilyProfile>;
  updateFamilyProfile: (
    id: string,
    patch: { name?: string; isActive?: boolean },
  ) => Promise<void>;
  setActivePlayers: (ids: string[]) => void;
  enableGame: (gameSlug: string, variations: string[]) => Promise<void>;
  removeGame: (gameSlug: string) => Promise<void>;
  addHouseRule: (input: {
    title: string;
    body: string;
    gameSlug?: string | null;
  }) => Promise<void>;
  addLocalGame: (game: Game) => Promise<void>;
  addInventoryItem: (input: {
    gameSlug: string;
    name: string;
    description: string;
    imageUrl?: string | null;
  }) => Promise<void>;
  removeInventoryItem: (id: string) => Promise<void>;
  uploadAsset: (file: File) => Promise<string>;
  recordMatch: (input: MatchInput) => Promise<GameNightMatch>;
  getLeaderboard: (
    gameSlug: string,
    modeId: string,
    limit?: number,
  ) => Promise<LeaderboardEntry[]>;
};

type LocalNight = {
  id: string;
  name: string;
  joinCode: string;
  hostUserId: string;
  memberUserIds: string[];
  createdAt: string;
  familyProfiles: FamilyProfile[];
  enabledGames: EnabledGame[];
  houseRules: FamilyRule[];
  localGames: LocalGame[];
  inventory: GameNightInventoryItem[];
  timeline: GameNightMatch[];
};

const emptyWorkspace: GameNightWorkspace = {
  gameNights: [],
  currentNightId: null,
  familyProfiles: [],
  enabledGames: [],
  houseRules: [],
  localGames: [],
  inventory: [],
  timeline: [],
  activePlayerIds: [],
};

function createId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function localStorageKey(key: string, suffix: string): string {
  return `${key}:${encodeURIComponent(suffix)}`;
}

function readLocalNights(): LocalNight[] {
  const saved = window.localStorage.getItem(LOCAL_NIGHTS_KEY);
  if (!saved) return [];
  try {
    const parsed: unknown = JSON.parse(saved);
    if (
      !Array.isArray(parsed) ||
      parsed.some(
        (night) =>
          !night ||
          typeof night !== "object" ||
          typeof night.id !== "string" ||
          typeof night.name !== "string" ||
          typeof night.joinCode !== "string" ||
          typeof night.hostUserId !== "string" ||
          !Array.isArray(night.memberUserIds) ||
          !Array.isArray(night.familyProfiles) ||
          !Array.isArray(night.enabledGames) ||
          !Array.isArray(night.houseRules) ||
          !Array.isArray(night.localGames) ||
          !Array.isArray(night.inventory) ||
          !Array.isArray(night.timeline),
      )
    ) {
      throw new Error("Saved Game Night data has an invalid shape.");
    }
    return parsed as LocalNight[];
  } catch (error) {
    console.error("Local Game Night data could not be read.", error);
    throw new Error(
      "Saved Game Night data is invalid. Export or clear this browser's saved data to continue.",
    );
  }
}

function writeLocalNights(nights: LocalNight[]): void {
  try {
    window.localStorage.setItem(LOCAL_NIGHTS_KEY, JSON.stringify(nights));
  } catch (error) {
    throw new Error("Game Night changes could not be saved in this browser.", {
      cause: error,
    });
  }
}

function readSelectedNight(userId: string): string | null {
  return window.localStorage.getItem(
    localStorageKey(CURRENT_NIGHT_KEY, userId),
  );
}

function saveSelectedNight(userId: string, nightId: string): void {
  window.localStorage.setItem(
    localStorageKey(CURRENT_NIGHT_KEY, userId),
    nightId,
  );
}

function readActivePlayerIds(userId: string, nightId: string): string[] {
  const stored = window.localStorage.getItem(
    localStorageKey(ACTIVE_PLAYERS_KEY, `${userId}:${nightId}`),
  );
  if (!stored) return [];
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed) || parsed.some((id) => typeof id !== "string")) {
      throw new Error("Saved active player selection has an invalid shape.");
    }
    return parsed;
  } catch (error) {
    console.error("Active player selection could not be read.", error);
    throw new Error("Saved active player selection is invalid.");
  }
}

function rowToGameNight(row: GameNightRow, role: "host" | "player"): GameNight {
  return {
    id: row.id,
    name: row.name,
    joinCode: row.join_code,
    hostUserId: row.host_user_id,
    createdAt: row.created_at,
    role,
  };
}

function rowsToProfiles(rows: FamilyProfileRow[]): FamilyProfile[] {
  return rows.map((row) => ({
    id: row.id,
    name: row.display_name,
    isActive: row.is_active,
    createdAt: row.created_at,
  }));
}

function rowsToTimeline(
  logs: MatchLogRow[],
  players: MatchPlayerRow[],
): GameNightMatch[] {
  const playersByLog = new Map<string, MatchPlayerRow[]>();
  for (const player of players) {
    const current = playersByLog.get(player.match_log_id) || [];
    current.push(player);
    playersByLog.set(player.match_log_id, current);
  }
  return logs.map((row) => ({
    id: row.id,
    gameSlug: row.game_slug,
    gameTitle: row.game_title,
    modeId: row.mode_id,
    modeName: row.mode_name,
    strategy: row.strategy,
    scoreDirection: row.score_direction,
    variation: row.variation,
    note: row.note,
    source: row.source,
    playedAt: row.played_at,
    players: (playersByLog.get(row.id) || [])
      .sort((a, b) => a.ordinal - b.ordinal)
      .map((player) => ({
        name: player.player_name,
        familyProfileId: player.family_profile_id,
        score: player.score,
        isWinner: player.is_winner,
        isAccountHolder: player.is_account_holder,
      })),
  }));
}

function gameNightError(error: unknown, fallback: string): Error {
  return error instanceof Error ? error : new Error(fallback);
}

function requireSupabase() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase is not configured for this deployment.");
  }
  return client;
}

function parseGame(value: unknown): Game {
  if (
    !value ||
    typeof value !== "object" ||
    !("slug" in value) ||
    typeof value.slug !== "string" ||
    !("title" in value) ||
    typeof value.title !== "string" ||
    !("alternateNames" in value) ||
    !Array.isArray(value.alternateNames) ||
    !("categorySlugs" in value) ||
    !Array.isArray(value.categorySlugs) ||
    !("eyebrow" in value) ||
    typeof value.eyebrow !== "string" ||
    !("description" in value) ||
    typeof value.description !== "string" ||
    !("players" in value) ||
    typeof value.players !== "string" ||
    !("setup" in value) ||
    typeof value.setup !== "string" ||
    !("age" in value) ||
    typeof value.age !== "string" ||
    !("duration" in value) ||
    typeof value.duration !== "string" ||
    !("equipment" in value) ||
    !Array.isArray(value.equipment) ||
    !("objective" in value) ||
    typeof value.objective !== "string" ||
    !("rules" in value) ||
    !Array.isArray(value.rules) ||
    !("accent" in value) ||
    typeof value.accent !== "string" ||
    !("icon" in value) ||
    typeof value.icon !== "string"
  ) {
    throw new Error("A saved local game has invalid game data.");
  }
  const stringArrays = [
    value.alternateNames,
    value.categorySlugs,
    value.equipment,
    value.rules,
  ];
  if (
    stringArrays.some((items) => items.some((item) => typeof item !== "string"))
  ) {
    throw new Error("A saved local game contains invalid list data.");
  }
  return value as Game;
}

export const GameNightContext = createContext<GameNightContextValue | null>(
  null,
);

export function GameNightProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded: authLoaded } = useAppAuth();
  const [workspace, setWorkspace] =
    useState<GameNightWorkspace>(emptyWorkspace);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(
    async (preferredNightId?: string) => {
      if (!user?.id) {
        setWorkspace(emptyWorkspace);
        setError("");
        return;
      }

      setIsLoading(true);
      setError("");
      try {
        if (!isSupabaseConfigured) {
          const accessible = readLocalNights().filter((night) =>
            night.memberUserIds.includes(user.id),
          );
          const selected =
            accessible.find(
              (night) =>
                night.id === (preferredNightId || readSelectedNight(user.id)),
            ) || accessible[0];
          const nextWorkspace: GameNightWorkspace = selected
            ? {
                gameNights: accessible.map((night) => ({
                  id: night.id,
                  name: night.name,
                  joinCode: night.joinCode,
                  hostUserId: night.hostUserId,
                  createdAt: night.createdAt,
                  role: night.hostUserId === user.id ? "host" : "player",
                })),
                currentNightId: selected.id,
                familyProfiles: selected.familyProfiles,
                enabledGames: selected.enabledGames,
                houseRules: selected.houseRules,
                localGames: selected.localGames,
                inventory: selected.inventory,
                timeline: selected.timeline
                  .slice()
                  .sort((a, b) => b.playedAt.localeCompare(a.playedAt)),
                activePlayerIds: readActivePlayerIds(user.id, selected.id),
              }
            : emptyWorkspace;
          if (selected) saveSelectedNight(user.id, selected.id);
          setWorkspace(nextWorkspace);
          return;
        }

        const client = requireSupabase();
        const { data: membershipRows, error: membershipsError } = await client
          .from("game_night_members")
          .select("game_night_id, role")
          .eq("user_id", user.id);
        if (membershipsError) throw membershipsError;

        const memberships = membershipRows || [];
        const ids = memberships.map((membership) => membership.game_night_id);
        if (!ids.length) {
          setWorkspace(emptyWorkspace);
          return;
        }
        const roles = new Map(
          memberships.map((membership) => [
            membership.game_night_id,
            membership.role,
          ]),
        );
        const { data: nightRows, error: nightsError } = await client
          .from("game_nights")
          .select("*")
          .in("id", ids)
          .order("created_at", { ascending: false });
        if (nightsError) throw nightsError;
        const nights = (nightRows || []).map((row) =>
          rowToGameNight(row, roles.get(row.id) === "host" ? "host" : "player"),
        );
        const selected =
          nights.find(
            (night) =>
              night.id === (preferredNightId || readSelectedNight(user.id)),
          ) || nights[0];
        if (!selected) {
          setWorkspace(emptyWorkspace);
          return;
        }
        saveSelectedNight(user.id, selected.id);

        const [
          profileResult,
          enabledResult,
          ruleResult,
          localGameResult,
          inventoryResult,
          logResult,
        ] = await Promise.all([
          client
            .from("family_profiles")
            .select("*")
            .eq("game_night_id", selected.id)
            .order("created_at"),
          client
            .from("game_night_games")
            .select("game_slug, enabled_variations")
            .eq("game_night_id", selected.id)
            .order("added_at"),
          client
            .from("house_rules")
            .select("*")
            .eq("game_night_id", selected.id)
            .order("created_at", { ascending: false }),
          client
            .from("custom_games")
            .select("id, game_data")
            .eq("game_night_id", selected.id)
            .order("created_at"),
          client
            .from("game_night_inventory")
            .select("*")
            .eq("game_night_id", selected.id)
            .order("created_at", { ascending: false }),
          client
            .from("match_logs")
            .select("*")
            .eq("game_night_id", selected.id)
            .order("played_at", { ascending: false }),
        ]);
        if (profileResult.error) throw profileResult.error;
        if (enabledResult.error) throw enabledResult.error;
        if (ruleResult.error) throw ruleResult.error;
        if (localGameResult.error) throw localGameResult.error;
        if (inventoryResult.error) throw inventoryResult.error;
        if (logResult.error) throw logResult.error;
        const logs = logResult.data || [];
        let playerRows: MatchPlayerRow[] = [];
        if (logs.length) {
          const { data, error: playersError } = await client
            .from("match_players")
            .select("*")
            .in(
              "match_log_id",
              logs.map((log) => log.id),
            )
            .order("ordinal");
          if (playersError) throw playersError;
          playerRows = data || [];
        }

        setWorkspace({
          gameNights: nights,
          currentNightId: selected.id,
          familyProfiles: rowsToProfiles(profileResult.data || []),
          enabledGames: (enabledResult.data || []).map((row) => ({
            gameSlug: row.game_slug,
            variations: row.enabled_variations,
          })),
          houseRules: (ruleResult.data || []).map((row: HouseRuleRow) => ({
            id: row.id,
            title: row.title,
            body: row.body,
            gameSlug: row.game_slug,
            createdAt: row.created_at,
          })),
          localGames: (localGameResult.data || []).map((row) => ({
            id: row.id,
            game: parseGame(row.game_data),
          })),
          inventory: (inventoryResult.data || []).map((row: InventoryRow) => ({
            id: row.id,
            gameSlug: row.game_slug,
            name: row.name,
            description: row.description,
            imageUrl: row.image_url,
          })),
          timeline: rowsToTimeline(logs, playerRows),
          activePlayerIds: readActivePlayerIds(user.id, selected.id),
        });
      } catch (cause) {
        const message = gameNightError(
          cause,
          "Game Night data could not be loaded.",
        );
        console.error("Game Night data could not be loaded.", cause);
        setError(message.message);
        throw message;
      } finally {
        setIsLoading(false);
      }
    },
    [user?.id],
  );

  useEffect(() => {
    if (!authLoaded) return;
    void refresh().catch(() => undefined);
  }, [authLoaded, refresh]);

  const currentNight =
    workspace.gameNights.find(
      (night) => night.id === workspace.currentNightId,
    ) || null;
  const isHost = currentNight?.role === "host";

  const createGameNight = useCallback(
    async (name: string) => {
      const cleanName = name.trim();
      if (!user?.id) throw new Error("Sign in before creating a Game Night.");
      if (cleanName.length < 1 || cleanName.length > 80) {
        throw new Error("Game Night name must be between 1 and 80 characters.");
      }
      if (isSupabaseConfigured) {
        const client = requireSupabase();
        const { data, error: createError } = await client.rpc(
          "create_game_night",
          { p_name: cleanName },
        );
        if (createError) throw createError;
        if (!data)
          throw new Error("Supabase did not return the new Game Night.");
        await refresh(data.id);
        const created = workspace.gameNights.find(
          (night) => night.id === data.id,
        );
        return created || rowToGameNight(data, "host");
      }

      const nights = readLocalNights();
      let joinCode = "";
      do {
        joinCode = Array.from({ length: 4 }, () =>
          "ABCDEFGHIJKLMNOPQRSTUVWXYZ".charAt(Math.floor(Math.random() * 26)),
        ).join("");
      } while (nights.some((night) => night.joinCode === joinCode));
      const localNight: LocalNight = {
        id: createId(),
        name: cleanName,
        joinCode,
        hostUserId: user.id,
        memberUserIds: [user.id],
        createdAt: new Date().toISOString(),
        familyProfiles: [],
        enabledGames: [],
        houseRules: [],
        localGames: [],
        inventory: [],
        timeline: [],
      };
      writeLocalNights([...nights, localNight]);
      await refresh(localNight.id);
      return {
        id: localNight.id,
        name: localNight.name,
        joinCode,
        hostUserId: user.id,
        createdAt: localNight.createdAt,
        role: "host" as const,
      };
    },
    [refresh, user?.id, workspace.gameNights],
  );

  const joinGameNight = useCallback(
    async (joinCode: string) => {
      const normalizedCode = joinCode.trim().toUpperCase();
      if (!user?.id) throw new Error("Sign in before joining a Game Night.");
      if (!/^[A-Z]{4}$/.test(normalizedCode)) {
        throw new Error("Join code must be four letters.");
      }
      if (isSupabaseConfigured) {
        const client = requireSupabase();
        const { data, error: joinError } = await client.rpc("join_game_night", {
          p_join_code: normalizedCode,
        });
        if (joinError) throw joinError;
        if (!data)
          throw new Error("Supabase did not return the joined Game Night.");
        await refresh(data.id);
        return rowToGameNight(
          data,
          data.host_user_id === user.id ? "host" : "player",
        );
      }

      const nights = readLocalNights();
      const match = nights.find((night) => night.joinCode === normalizedCode);
      if (!match)
        throw new Error("No Game Night matches that code in this browser.");
      if (!match.memberUserIds.includes(user.id)) {
        match.memberUserIds.push(user.id);
        writeLocalNights(nights);
      }
      await refresh(match.id);
      return {
        id: match.id,
        name: match.name,
        joinCode: match.joinCode,
        hostUserId: match.hostUserId,
        createdAt: match.createdAt,
        role:
          match.hostUserId === user.id
            ? ("host" as const)
            : ("player" as const),
      };
    },
    [refresh, user?.id],
  );

  const selectGameNight = useCallback(
    async (id: string) => {
      if (!user?.id) throw new Error("Sign in to select a Game Night.");
      if (!workspace.gameNights.some((night) => night.id === id)) {
        throw new Error("That Game Night is not available to this account.");
      }
      saveSelectedNight(user.id, id);
      await refresh(id);
    },
    [refresh, user?.id, workspace.gameNights],
  );

  const requireCurrentNight = useCallback(() => {
    if (!currentNight || !user?.id) {
      throw new Error("Select a Game Night and sign in first.");
    }
    return { night: currentNight, userId: user.id };
  }, [currentNight, user?.id]);

  const requireHost = useCallback(() => {
    const context = requireCurrentNight();
    if (!isHost)
      throw new Error("Only this Game Night's host can make that change.");
    return context;
  }, [isHost, requireCurrentNight]);

  const addFamilyProfile = useCallback(
    async (name: string) => {
      const { night, userId } = requireHost();
      const cleanName = name.trim();
      if (!cleanName || cleanName.length > 32) {
        throw new Error("Profile name must be between 1 and 32 characters.");
      }
      if (isSupabaseConfigured) {
        const { data, error: insertError } = await requireSupabase()
          .from("family_profiles")
          .insert({
            game_night_id: night.id,
            display_name: cleanName,
            created_by: userId,
          })
          .select("*")
          .single();
        if (insertError) throw insertError;
        await refresh(night.id);
        return {
          id: data.id,
          name: data.display_name,
          isActive: data.is_active,
          createdAt: data.created_at,
        };
      }
      const profile = {
        id: createId(),
        name: cleanName,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      const nights = readLocalNights();
      const target = nights.find((item) => item.id === night.id);
      if (!target)
        throw new Error("Game Night could not be found in this browser.");
      target.familyProfiles.push(profile);
      writeLocalNights(nights);
      await refresh(night.id);
      return profile;
    },
    [refresh, requireHost],
  );

  const updateFamilyProfile = useCallback(
    async (id: string, patch: { name?: string; isActive?: boolean }) => {
      const { night } = requireHost();
      const cleanPatch = {
        ...(patch.name !== undefined
          ? { display_name: patch.name.trim() }
          : {}),
        ...(patch.isActive !== undefined ? { is_active: patch.isActive } : {}),
      };
      if (
        patch.name !== undefined &&
        (!cleanPatch.display_name || cleanPatch.display_name.length > 32)
      ) {
        throw new Error("Profile name must be between 1 and 32 characters.");
      }
      if (isSupabaseConfigured) {
        const { error: updateError } = await requireSupabase()
          .from("family_profiles")
          .update(cleanPatch)
          .eq("id", id)
          .eq("game_night_id", night.id);
        if (updateError) throw updateError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        const profile = target?.familyProfiles.find((item) => item.id === id);
        if (!profile) throw new Error("Family profile could not be found.");
        if (patch.name !== undefined) profile.name = patch.name.trim();
        if (patch.isActive !== undefined) profile.isActive = patch.isActive;
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const setActivePlayers = useCallback(
    (ids: string[]) => {
      const { night, userId } = requireCurrentNight();
      const validIds = ids.filter((id) =>
        workspace.familyProfiles.some(
          (profile) => profile.id === id && profile.isActive,
        ),
      );
      window.localStorage.setItem(
        localStorageKey(ACTIVE_PLAYERS_KEY, `${userId}:${night.id}`),
        JSON.stringify(Array.from(new Set(validIds))),
      );
      setWorkspace((current) => ({
        ...current,
        activePlayerIds: Array.from(new Set(validIds)),
      }));
    },
    [requireCurrentNight, workspace.familyProfiles],
  );

  const enableGame = useCallback(
    async (gameSlug: string, variations: string[]) => {
      const { night, userId } = requireHost();
      if (isSupabaseConfigured) {
        const { error: upsertError } = await requireSupabase()
          .from("game_night_games")
          .upsert(
            {
              game_night_id: night.id,
              game_slug: gameSlug,
              enabled_variations: variations,
              added_by: userId,
            },
            { onConflict: "game_night_id,game_slug" },
          );
        if (upsertError) throw upsertError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        if (!target)
          throw new Error("Game Night could not be found in this browser.");
        const existing = target.enabledGames.find(
          (game) => game.gameSlug === gameSlug,
        );
        if (existing) existing.variations = [...variations];
        else
          target.enabledGames.push({ gameSlug, variations: [...variations] });
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const removeGame = useCallback(
    async (gameSlug: string) => {
      const { night } = requireHost();
      if (isSupabaseConfigured) {
        const { error: deleteError } = await requireSupabase()
          .from("game_night_games")
          .delete()
          .eq("game_night_id", night.id)
          .eq("game_slug", gameSlug);
        if (deleteError) throw deleteError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        if (!target)
          throw new Error("Game Night could not be found in this browser.");
        target.enabledGames = target.enabledGames.filter(
          (game) => game.gameSlug !== gameSlug,
        );
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const addHouseRule = useCallback(
    async (input: {
      title: string;
      body: string;
      gameSlug?: string | null;
    }) => {
      const { night, userId } = requireHost();
      const title = input.title.trim();
      const body = input.body.trim();
      if (!title || title.length > 100 || !body || body.length > 5000) {
        throw new Error(
          "A rule needs a title and body within the allowed length.",
        );
      }
      if (isSupabaseConfigured) {
        const { error: insertError } = await requireSupabase()
          .from("house_rules")
          .insert({
            game_night_id: night.id,
            title,
            body,
            game_slug: input.gameSlug || null,
            created_by: userId,
          });
        if (insertError) throw insertError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        if (!target)
          throw new Error("Game Night could not be found in this browser.");
        target.houseRules.unshift({
          id: createId(),
          title,
          body,
          gameSlug: input.gameSlug || null,
          createdAt: new Date().toISOString(),
        });
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const addLocalGame = useCallback(
    async (game: Game) => {
      const { night, userId } = requireHost();
      if (!game.slug.trim() || !game.title.trim()) {
        throw new Error("A local game needs a title and slug.");
      }
      if (isSupabaseConfigured) {
        const { error: insertError } = await requireSupabase()
          .from("custom_games")
          .insert({
            game_night_id: night.id,
            slug: game.slug,
            game_data: JSON.parse(JSON.stringify(game)),
            created_by: userId,
          });
        if (insertError) throw insertError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        if (!target)
          throw new Error("Game Night could not be found in this browser.");
        if (target.localGames.some((item) => item.game.slug === game.slug)) {
          throw new Error("A local game with that slug already exists.");
        }
        target.localGames.push({ id: createId(), game });
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const addInventoryItem = useCallback(
    async (input: {
      gameSlug: string;
      name: string;
      description: string;
      imageUrl?: string | null;
    }) => {
      const { night, userId } = requireHost();
      const name = input.name.trim();
      if (!name || name.length > 120) {
        throw new Error(
          "Inventory item name must be between 1 and 120 characters.",
        );
      }
      if (isSupabaseConfigured) {
        const { error: insertError } = await requireSupabase()
          .from("game_night_inventory")
          .insert({
            game_night_id: night.id,
            game_slug: input.gameSlug,
            name,
            description: input.description.trim(),
            image_url: input.imageUrl || null,
            created_by: userId,
          });
        if (insertError) throw insertError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        if (!target)
          throw new Error("Game Night could not be found in this browser.");
        target.inventory.unshift({
          id: createId(),
          gameSlug: input.gameSlug,
          name,
          description: input.description.trim(),
          imageUrl: input.imageUrl || null,
        });
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const removeInventoryItem = useCallback(
    async (id: string) => {
      const { night } = requireHost();
      if (isSupabaseConfigured) {
        const { error: deleteError } = await requireSupabase()
          .from("game_night_inventory")
          .delete()
          .eq("id", id)
          .eq("game_night_id", night.id);
        if (deleteError) throw deleteError;
      } else {
        const nights = readLocalNights();
        const target = nights.find((item) => item.id === night.id);
        if (!target)
          throw new Error("Game Night could not be found in this browser.");
        target.inventory = target.inventory.filter((item) => item.id !== id);
        writeLocalNights(nights);
      }
      await refresh(night.id);
    },
    [refresh, requireHost],
  );

  const uploadAsset = useCallback(
    async (file: File) => {
      const { night } = requireHost();
      if (!file.type.startsWith("image/") || file.size > 8 * 1024 * 1024) {
        throw new Error("Choose an image file smaller than 8 MB.");
      }
      if (!isSupabaseConfigured) {
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            typeof reader.result === "string"
              ? resolve(reader.result)
              : reject(new Error("The image could not be read."));
          reader.onerror = () =>
            reject(new Error("The image could not be read."));
          reader.readAsDataURL(file);
        });
      }
      const client = requireSupabase();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
      const path = `${night.id}/${createId()}-${safeName}`;
      const { error: uploadError } = await client.storage
        .from("game-night-assets")
        .upload(path, file, { upsert: false });
      if (uploadError) throw uploadError;
      return client.storage.from("game-night-assets").getPublicUrl(path).data
        .publicUrl;
    },
    [requireHost],
  );

  const recordMatch = useCallback(
    async (input: MatchInput) => {
      const userId = user?.id;
      if (!userId)
        throw new Error("Sign in before saving a Game Night result.");
      const nightId = input.gameNightId || workspace.currentNightId;
      if (!nightId)
        throw new Error("Select a Game Night before recording a result.");
      if (input.players.length < 1 || input.players.length > 8) {
        throw new Error("A table result must have between 1 and 8 players.");
      }
      if (isSupabaseConfigured) {
        const client = requireSupabase();
        if (input.originSessionId) {
          const { data: existing, error: existingError } = await client
            .from("match_logs")
            .select("*")
            .eq("game_night_id", nightId)
            .eq("origin_session_id", input.originSessionId)
            .maybeSingle();
          if (existingError) throw existingError;
          if (existing) {
            await refresh(nightId);
            return (
              workspace.timeline.find((match) => match.id === existing.id) || {
                ...input,
                id: existing.id,
                gameNightId: undefined,
                originSessionId: undefined,
              }
            );
          }
        }
        const { data: log, error: logError } = await client
          .from("match_logs")
          .insert({
            game_night_id: nightId,
            game_slug: input.gameSlug,
            game_title: input.gameTitle,
            mode_id: input.modeId,
            mode_name: input.modeName,
            strategy: input.strategy,
            score_direction: input.scoreDirection,
            variation: input.variation,
            note: input.note,
            source: input.source,
            origin_session_id: input.originSessionId || null,
            recorded_by: userId,
            played_at: input.playedAt,
          })
          .select("*")
          .single();
        if (logError) throw logError;
        const playerRows = input.players.map((player, index) => ({
          match_log_id: log.id,
          family_profile_id: player.familyProfileId,
          player_name: player.name,
          score: player.score,
          is_winner: player.isWinner,
          is_account_holder: player.isAccountHolder,
          ordinal: index + 1,
          created_by: userId,
        }));
        const { error: playersError } = await client
          .from("match_players")
          .insert(playerRows);
        if (playersError) {
          const { error: cleanupError } = await client
            .from("match_logs")
            .delete()
            .eq("id", log.id);
          if (cleanupError) {
            console.error(
              "An incomplete Game Night result could not be removed.",
              cleanupError,
            );
          }
          throw playersError;
        }
        await refresh(nightId);
        return {
          ...input,
          id: log.id,
        };
      }

      const nights = readLocalNights();
      const target = nights.find((night) => night.id === nightId);
      if (!target || !target.memberUserIds.includes(userId)) {
        throw new Error(
          "This account is not a member of the selected Game Night.",
        );
      }
      if (
        input.originSessionId &&
        target.timeline.some((match) => match.id === input.originSessionId)
      ) {
        return target.timeline.find(
          (match) => match.id === input.originSessionId,
        )!;
      }
      const match: GameNightMatch = {
        ...input,
        id: input.originSessionId || createId(),
      };
      target.timeline.unshift(match);
      writeLocalNights(nights);
      await refresh(nightId);
      return match;
    },
    [refresh, user?.id, workspace.currentNightId, workspace.timeline],
  );

  const getLeaderboard = useCallback(
    async (gameSlug: string, modeId: string, limit = 25) => {
      if (isSupabaseConfigured) {
        const { data, error: leaderboardError } = await requireSupabase().rpc(
          "global_game_leaderboard",
          { p_game_slug: gameSlug, p_mode_id: modeId, p_limit: limit },
        );
        if (leaderboardError) throw leaderboardError;
        return (data || []).map((row) => ({
          profileId: row.family_profile_id,
          profileName: row.profile_name,
          gameNightName: row.game_night_name,
          gamesPlayed: Number(row.games_played),
          wins: Number(row.wins),
          score: row.score,
        }));
      }

      const nights = readLocalNights();
      const rows: LeaderboardEntry[] = [];
      for (const night of nights) {
        for (const profile of night.familyProfiles) {
          const matches = night.timeline.filter(
            (match) =>
              match.gameSlug === gameSlug &&
              match.modeId === modeId &&
              match.players.some(
                (player) => player.familyProfileId === profile.id,
              ),
          );
          if (!matches.length) continue;
          const playerRows = matches.flatMap((match) =>
            match.players.filter(
              (player) => player.familyProfileId === profile.id,
            ),
          );
          const scores = playerRows
            .map((player) => player.score)
            .filter((score): score is number => score !== null);
          const lowestWins = matches.some(
            (match) => match.scoreDirection === "lowest",
          );
          rows.push({
            profileId: profile.id,
            profileName: profile.name,
            gameNightName: night.name,
            gamesPlayed: matches.length,
            wins: playerRows.filter((player) => player.isWinner).length,
            score: scores.length
              ? lowestWins
                ? Math.min(...scores)
                : Math.max(...scores)
              : null,
          });
        }
      }
      return rows
        .sort((a, b) => b.wins - a.wins || (b.score || 0) - (a.score || 0))
        .slice(0, limit);
    },
    [],
  );

  const value = useMemo<GameNightContextValue>(
    () => ({
      ...workspace,
      isConfigured: isSupabaseConfigured,
      isLoading,
      error,
      isHost: Boolean(isHost),
      createGameNight,
      joinGameNight,
      selectGameNight,
      refresh: () => refresh(),
      addFamilyProfile,
      updateFamilyProfile,
      setActivePlayers,
      enableGame,
      removeGame,
      addHouseRule,
      addLocalGame,
      addInventoryItem,
      removeInventoryItem,
      uploadAsset,
      recordMatch,
      getLeaderboard,
    }),
    [
      workspace,
      isLoading,
      error,
      isHost,
      createGameNight,
      joinGameNight,
      selectGameNight,
      refresh,
      addFamilyProfile,
      updateFamilyProfile,
      setActivePlayers,
      enableGame,
      removeGame,
      addHouseRule,
      addLocalGame,
      addInventoryItem,
      removeInventoryItem,
      uploadAsset,
      recordMatch,
      getLeaderboard,
    ],
  );

  return (
    <GameNightContext.Provider value={value}>
      {children}
    </GameNightContext.Provider>
  );
}

export function useGameNight(): GameNightContextValue {
  const value = useContext(GameNightContext);
  if (!value) throw new Error("GameNightProvider is missing.");
=======
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useUser } from '@clerk/react';
import { getGameNight, listGameNights } from '@workspace/api-client-react';
import type { GameNightDetail, GameNightInvitation, GameNightSummary } from '@workspace/api-client-react';

const ACTIVE_GAME_NIGHT_KEY = 'games-io.active-game-night.v1';

type GameNightContextValue = {
  gameNights: GameNightSummary[];
  invitations: GameNightInvitation[];
  selectedId: string;
  selected: GameNightDetail | undefined;
  loading: boolean;
  error: string;
  selectGameNight: (id: string) => Promise<void>;
  refreshGameNights: (preferredId?: string) => Promise<void>;
};

const GameNightContext = createContext<GameNightContextValue | null>(null);

export function GameNightProvider({ children }: { children: ReactNode }) {
  const { user, isLoaded } = useUser();
  const userId = user?.id;
  const [gameNights, setGameNights] = useState<GameNightSummary[]>([]);
  const [invitations, setInvitations] = useState<GameNightInvitation[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selected, setSelected] = useState<GameNightDetail>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestVersion = useRef(0);
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const refreshGameNights = useCallback(async (preferredId?: string) => {
    const version = ++requestVersion.current;
    if (!userId) {
      setGameNights([]);
      setInvitations([]);
      setSelectedId('');
      setSelected(undefined);
      setLoading(false);
      setError('');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const result = await listGameNights();
      if (version !== requestVersion.current) return;
      setGameNights(result.gameNights);
      setInvitations(result.invitations);
      let rememberedId = preferredId || selectedIdRef.current;
      if (!rememberedId) {
        try { rememberedId = window.localStorage.getItem(ACTIVE_GAME_NIGHT_KEY) || ''; } catch { rememberedId = ''; }
      }
      const nextId = result.gameNights.some((night) => night.id === rememberedId)
        ? rememberedId
        : result.gameNights[0]?.id || '';
      setSelectedId(nextId);
      try {
        if (nextId) window.localStorage.setItem(ACTIVE_GAME_NIGHT_KEY, nextId);
        else window.localStorage.removeItem(ACTIVE_GAME_NIGHT_KEY);
      } catch { /* Group selection still works for this session. */ }
      if (!nextId) {
        setSelected(undefined);
        return;
      }
      const detail = await getGameNight(nextId);
      if (version === requestVersion.current) setSelected(detail);
    } catch {
      if (version === requestVersion.current) setError('Game Nights could not be loaded. Try again.');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [userId]);

  const selectGameNight = useCallback(async (id: string) => {
    const version = ++requestVersion.current;
    setSelectedId(id);
    setError('');
    try { window.localStorage.setItem(ACTIVE_GAME_NIGHT_KEY, id); } catch { /* Selection remains in memory. */ }
    if (!id) {
      setSelected(undefined);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const detail = await getGameNight(id);
      if (version === requestVersion.current) setSelected(detail);
    } catch {
      if (version === requestVersion.current) {
        setSelected(undefined);
        setError('This Game Night could not be opened. Check your membership and try again.');
      }
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    void refreshGameNights();
    return () => { requestVersion.current += 1; };
  }, [isLoaded, userId, refreshGameNights]);

  const value = useMemo(() => ({
    gameNights,
    invitations,
    selectedId,
    selected,
    loading,
    error,
    selectGameNight,
    refreshGameNights,
  }), [gameNights, invitations, selectedId, selected, loading, error, selectGameNight, refreshGameNights]);

  return <GameNightContext.Provider value={value}>{children}</GameNightContext.Provider>;
}

export function useGameNight() {
  const value = useContext(GameNightContext);
  if (!value) throw new Error('useGameNight must be used within GameNightProvider.');
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33
  return value;
}
