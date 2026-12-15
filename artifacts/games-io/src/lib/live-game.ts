import {
  getSupabaseClient,
  type LiveGameSessionRow,
} from "./supabase";

export type LiveGamePlayerSnapshot = {
  name: string;
  score: number | null;
  isWinner: boolean;
};

export type LiveGameSnapshot = {
  id: string;
  gameNightId: string;
  hostUserId: string;
  gameSlug: string;
  gameTitle: string;
  modeName: string;
  scoreDirection: "highest" | "lowest" | null;
  players: LiveGamePlayerSnapshot[];
  startedAt: string;
  updatedAt: string;
  isLive: boolean;
};

export type LiveGameSnapshotInput = Omit<
  LiveGameSnapshot,
  "updatedAt"
>;

export async function saveLiveGameSnapshot(
  snapshot: LiveGameSnapshotInput,
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase is required to share a live Game Night score.");
  }
  const { error } = await client.from("live_game_sessions").upsert(
    {
      id: snapshot.id,
      game_night_id: snapshot.gameNightId,
      host_user_id: snapshot.hostUserId,
      game_slug: snapshot.gameSlug,
      game_title: snapshot.gameTitle,
      mode_name: snapshot.modeName,
      score_direction: snapshot.scoreDirection,
      players: snapshot.players,
      started_at: snapshot.startedAt,
      updated_at: new Date().toISOString(),
      is_live: snapshot.isLive,
    },
    { onConflict: "id" },
  );
  if (error) {
    throw new Error(
      "Live score could not be shared. Check the v2.4 Supabase migration and Game Night membership.",
      { cause: error },
    );
  }
}

function parsePlayers(value: LiveGameSessionRow["players"]): LiveGamePlayerSnapshot[] {
  if (!Array.isArray(value)) {
    throw new Error("The shared live score has invalid player data.");
  }
  return value.map((player) => {
    if (
      !player ||
      typeof player !== "object" ||
      !("name" in player) ||
      typeof player.name !== "string" ||
      !("score" in player) ||
      (typeof player.score !== "number" && player.score !== null) ||
      !("isWinner" in player) ||
      typeof player.isWinner !== "boolean"
    ) {
      throw new Error("The shared live score has invalid player data.");
    }
    return {
      name: player.name,
      score: player.score,
      isWinner: player.isWinner,
    };
  });
}

function rowToSnapshot(row: LiveGameSessionRow): LiveGameSnapshot {
  return {
    id: row.id,
    gameNightId: row.game_night_id,
    hostUserId: row.host_user_id,
    gameSlug: row.game_slug,
    gameTitle: row.game_title,
    modeName: row.mode_name,
    scoreDirection: row.score_direction,
    players: parsePlayers(row.players),
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    isLive: row.is_live,
  };
}

export async function getLiveGameSnapshot(
  id: string,
): Promise<LiveGameSnapshot> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase is required to view a shared live score.");
  }
  const { data, error } = await client
    .from("live_game_sessions")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    throw new Error(
      "Live score could not be loaded. Sign in with an account that belongs to this Game Night.",
      { cause: error },
    );
  }
  if (!data) {
    throw new Error(
      "This live game was not found or your account is not a member of its Game Night.",
    );
  }
  return rowToSnapshot(data);
}

export function getLiveGameUrl(id: string): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}live/${encodeURIComponent(id)}`;
}
