import type { Leaderboard } from "./generated/api.schemas";

export interface GameNightLocalGame {
  id: string;
  slug: string;
  title: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  rules: string;
  scorekeeperModes: Array<{
    id: string;
    name: string;
    strategy: "points" | "winner";
    direction?: "highest" | "lowest";
    targetScore?: number;
  }>;
  variations: string[];
  createdAt: string;
}

export interface GameNightHouseRules {
  gameSlug: string;
  rulesText: string | null;
  variation: string | null;
  rulesVersion: string | null;
  updatedAt: string;
}

export interface GameNightDetail {
  night: {
    id: string;
    name: string;
    accessMode: "private" | "family" | "public";
    joinCode: string | null;
    role: "host" | "member";
    memberCount: number;
  };
  members: unknown[];
  profiles: unknown[];
  houseRules: GameNightHouseRules[];
  localGames: GameNightLocalGame[];
  selectedGames: unknown[];
  timeline: unknown[];
}

export async function saveGameNightHouseRules(
  gameNightId: string,
  gameSlug: string,
  body: {
    rulesText: string | null;
    variation: string | null;
    rulesVersion: string | null;
  },
): Promise<GameNightHouseRules> {
  const response = await fetch(`/api/game-nights/${encodeURIComponent(gameNightId)}/house-rules/${encodeURIComponent(gameSlug)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function getFamilyGameLeaderboard(
  gameSlug: string,
  modeId: string,
  _gameNightId: string,
): Promise<Leaderboard> {
  const response = await fetch(`/api/games/${encodeURIComponent(gameSlug)}/modes/${encodeURIComponent(modeId)}/leaderboard`, {
    credentials: "include",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function getGlobalGameLeaderboard(
  gameSlug: string,
  modeId: string,
): Promise<Leaderboard> {
  const response = await fetch(`/api/games/${encodeURIComponent(gameSlug)}/modes/${encodeURIComponent(modeId)}/leaderboard`, {
    credentials: "include",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
