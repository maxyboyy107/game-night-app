import { useEffect, useMemo, useState } from "react";
import { Trophy } from "lucide-react";
import type { Game } from "../data/games";
import { useGameNight } from "../contexts/GameNightContext";

type Props = {
  game: Game;
};

type Entry = {
  id: string;
  name: string;
  gameNightName: string;
  gamesPlayed: number;
  wins: number;
  score: number | null;
};

export function GameNightLeaderboard({ game }: Props) {
  const night = useGameNight();
  const [scope, setScope] = useState<"family" | "global">("family");
  const [modeId, setModeId] = useState(
    game.scorekeeperModes?.[0]?.id || "points",
  );
  const [globalEntries, setGlobalEntries] = useState<Entry[]>([]);
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [error, setError] = useState("");
  const mode = game.scorekeeperModes?.find((item) => item.id === modeId) ||
    game.scorekeeperModes?.[0] || {
      id: "points",
      name: "Points game",
      strategy: "points" as const,
      direction: "highest" as const,
    };

  const familyEntries = useMemo<Entry[]>(() => {
    if (!night.currentNightId) return [];
    return night.familyProfiles
      .map((profile) => {
        const matches = night.timeline.filter(
          (match) =>
            match.gameSlug === game.slug &&
            match.modeId === mode.id &&
            match.players.some(
              (player) => player.familyProfileId === profile.id,
            ),
        );
        const results = matches.flatMap((match) =>
          match.players.filter(
            (player) => player.familyProfileId === profile.id,
          ),
        );
        const scores = results
          .map((player) => player.score)
          .filter((score): score is number => score !== null);
        const score =
          mode.strategy === "winner" || !scores.length
            ? null
            : mode.direction === "lowest"
              ? Math.min(...scores)
              : Math.max(...scores);
        return {
          id: profile.id,
          name: profile.name,
          gameNightName:
            night.gameNights.find((item) => item.id === night.currentNightId)
              ?.name || "",
          gamesPlayed: matches.length,
          wins: results.filter((player) => player.isWinner).length,
          score,
        };
      })
      .filter((entry) => entry.gamesPlayed > 0)
      .sort((a, b) => {
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (a.score === null || b.score === null) return 0;
        return mode.direction === "lowest"
          ? a.score - b.score
          : b.score - a.score;
      })
      .slice(0, 10);
  }, [
    game.slug,
    mode.direction,
    mode.id,
    mode.strategy,
    night.currentNightId,
    night.familyProfiles,
    night.gameNights,
    night.timeline,
  ]);

  useEffect(() => {
    if (scope !== "global" || !night.currentNightId) return;
    let active = true;
    setLoadingGlobal(true);
    setError("");
    void night
      .getLeaderboard(game.slug, mode.id, 10)
      .then((entries) => {
        if (!active) return;
        setGlobalEntries(
          entries.map((entry) => ({
            id: entry.profileId,
            name: entry.profileName,
            gameNightName: entry.gameNightName,
            gamesPlayed: entry.gamesPlayed,
            wins: entry.wins,
            score: entry.score,
          })),
        );
      })
      .catch((cause: unknown) => {
        if (!active) return;
        console.error(
          "Global Game Night leaderboard could not be loaded.",
          cause,
        );
        setError(
          cause instanceof Error
            ? cause.message
            : "Global leaderboard could not be loaded.",
        );
      })
      .finally(() => {
        if (active) setLoadingGlobal(false);
      });
    return () => {
      active = false;
    };
  }, [game.slug, mode.id, night.currentNightId, night.getLeaderboard, scope]);

  if (!night.currentNightId) return null;
  const entries = scope === "family" ? familyEntries : globalEntries;

  return (
    <section
      className="no-print mt-8 rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5"
      data-testid="section-game-night-leaderboard"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f9be4b]">
            Game Night scores
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">
            Leaderboard
          </h2>
        </div>
        <div
          className="flex rounded-lg border border-white/10 p-1"
          role="group"
          aria-label="Leaderboard scope"
        >
          {(["family", "global"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setScope(value)}
              className={`rounded-md px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.1em] ${scope === value ? "bg-[#f9be4b] text-[#171821]" : "text-[#898997] hover:text-[#f7f0e4]"}`}
              data-testid={`button-leaderboard-${value}`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      {game.scorekeeperModes?.length ? (
        <label className="mt-4 block max-w-xs text-[10px] font-bold uppercase tracking-[0.12em] text-[#898997]">
          Scorekeeper mode
          <select
            value={mode.id}
            onChange={(event) => setModeId(event.target.value)}
            className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm font-normal normal-case tracking-normal text-[#f7f0e4]"
            aria-label="Leaderboard scorekeeper mode"
            data-testid="select-leaderboard-mode"
          >
            {game.scorekeeperModes.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {error && (
        <p
          className="mt-3 text-xs text-[#ff9b90]"
          role="alert"
          data-testid="status-game-night-leaderboard-error"
        >
          {error}
        </p>
      )}
      {loadingGlobal && (
        <p className="mt-4 text-xs text-[#898997]" role="status">
          Loading global results…
        </p>
      )}
      {!loadingGlobal && !error && entries.length ? (
        <ol className="mt-4 space-y-2">
          {entries.map((entry, index) => (
            <li
              key={`${entry.id}-${index}`}
              className="flex items-center gap-3 rounded-xl bg-[#12131a] p-3"
              data-testid={`row-game-night-leaderboard-${index}`}
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#f9be4b]/10 font-mono text-xs font-bold text-[#f9be4b]">
                {index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {entry.name}
                  {scope === "global" ? (
                    <span className="font-normal text-[#898997]">
                      {" "}
                      ({entry.gameNightName})
                    </span>
                  ) : null}
                </p>
                <p className="text-[10px] text-[#777984]">
                  {entry.gamesPlayed} played · {entry.wins} wins
                </p>
              </div>
              <span className="font-mono text-sm font-bold text-[#f9be4b]">
                {entry.score ?? (entry.wins ? "W" : "—")}
              </span>
            </li>
          ))}
        </ol>
      ) : !loadingGlobal && !error ? (
        <div className="mt-4 rounded-xl border border-dashed border-white/15 px-4 py-7 text-center text-sm text-[#898997]">
          <Trophy className="mx-auto mb-2 text-[#f9be4b]" size={20} />
          No {scope} scores for this mode yet.
        </div>
      ) : null}
      <p className="mt-3 text-[10px] leading-5 text-[#777984]">
        {scope === "family"
          ? "Scores from this Game Night only."
          : "Top family profiles across Game Nights, with their Game Night shown."}
      </p>
    </section>
  );
}
