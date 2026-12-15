import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Clock3, Trophy } from "lucide-react";
import { Link } from "wouter";
import { useAppAuth } from "../contexts/AppAuthContext";
import {
  getLiveGameSnapshot,
  type LiveGameSnapshot,
} from "../lib/live-game";

export function LiveGameViewer({ sessionId }: { sessionId: string }) {
  const { user, isLoaded } = useAppAuth();
  const [snapshot, setSnapshot] = useState<LiveGameSnapshot>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lastRefresh, setLastRefresh] = useState("");

  const refresh = useCallback(async () => {
    if (!user) return;
    try {
      const current = await getLiveGameSnapshot(sessionId);
      setSnapshot(current);
      setError("");
      setLastRefresh(new Date().toLocaleTimeString());
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The shared live score could not be refreshed.",
      );
    } finally {
      setLoading(false);
    }
  }, [sessionId, user]);

  useEffect(() => {
    if (isLoaded && user) void refresh();
    else if (isLoaded) setLoading(false);
  }, [isLoaded, refresh, user]);

  useEffect(() => {
    if (!snapshot?.isLive) return;
    const timer = window.setInterval(() => void refresh(), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh, snapshot?.isLive]);

  if (!isLoaded || loading) {
    return (
      <section
        className="mx-auto max-w-3xl px-5 py-20 text-center text-sm text-[#898997]"
        role="status"
        data-testid="status-live-view-loading"
      >
        Loading live Game Night score…
      </section>
    );
  }

  if (!user) {
    return (
      <section
        className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center"
        data-testid="status-live-view-sign-in"
      >
        <h1 className="text-3xl font-semibold">Members-only live score</h1>
        <p className="mt-3 text-sm text-[#898997]">
          Sign in with an account that belongs to this Game Night to view the
          live leaderboard.
        </p>
        <Link
          href="/sign-in"
          className="mt-6 rounded-xl bg-[#f9be4b] px-5 py-3 text-sm font-bold text-[#171821]"
          data-testid="link-live-view-sign-in"
        >
          Sign in
        </Link>
      </section>
    );
  }

  if (!snapshot) {
    return (
      <section
        className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center"
        data-testid="status-live-view-error"
      >
        <p className="text-sm text-[#ff9b90]" role="alert">
          {error || "This live game could not be loaded."}
        </p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void refresh();
          }}
          className="mt-5 rounded-xl bg-[#f9be4b] px-4 py-2 text-sm font-bold text-[#171821]"
          data-testid="button-retry-live-view"
        >
          Try again
        </button>
      </section>
    );
  }

  const players = snapshot.players
    .map((player, index) => ({ ...player, originalIndex: index }))
    .sort((left, right) => {
      if (left.isWinner !== right.isWinner) return left.isWinner ? -1 : 1;
      if (left.score === null) return right.score === null ? 0 : 1;
      if (right.score === null) return -1;
      return snapshot.scoreDirection === "lowest"
        ? left.score - right.score
        : right.score - left.score;
    });

  return (
    <section
      className="page-enter mx-auto max-w-[900px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14"
      data-testid="page-live-game-viewer"
    >
      <Link
        href="/game-night"
        className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-[#a2a2ae] hover:text-[#42d1b1]"
      >
        <ArrowLeft size={16} /> Back to Game Night
      </Link>
      {error ? (
        <p
          className="mb-4 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.06] p-3 text-sm text-[#ffb5ac]"
          role="alert"
          data-testid="status-live-view-refresh-error"
        >
          {error} Showing the most recent scores we received.
        </p>
      ) : null}
      <div className="rounded-3xl border border-[#42d1b1]/20 bg-[#12201e]/35 p-6 sm:p-8">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-[#42d1b1]">
          <span
            className={`h-2 w-2 rounded-full ${snapshot.isLive ? "animate-pulse bg-[#42d1b1]" : "bg-[#898997]"}`}
          />
          {snapshot.isLive ? "Live Game Night" : "Completed Game Night"}
        </p>
        <h1
          className="mt-3 text-4xl font-semibold tracking-[-0.07em] sm:text-5xl"
          data-testid="text-live-view-game-title"
        >
          {snapshot.gameTitle}
        </h1>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#a2a2ae]">
          <span>{snapshot.modeName}</span>
          <span>Game Night ID · {snapshot.gameNightId}</span>
          <span>Live game ID · {snapshot.id}</span>
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-[#777984]">
          <Clock3 size={13} />
          {snapshot.isLive
            ? `Updates every minute · last refreshed ${lastRefresh}`
            : `Final scores · last refreshed ${lastRefresh}`}
        </p>
      </div>

      <section
        className="mt-6 rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-7"
        aria-label="Live leaderboard"
        data-testid="panel-live-leaderboard"
      >
        <div className="flex items-center gap-2">
          <Trophy className="text-[#f9be4b]" size={18} />
          <h2 className="text-xl font-semibold">Current leaderboard</h2>
        </div>
        {players.length ? (
          <ol className="mt-5 space-y-2">
            {players.map((player, index) => (
              <li
                key={`${player.name}-${player.originalIndex}`}
                className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#12131a] p-4"
                data-testid={`row-live-leaderboard-${index}`}
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#f9be4b]/10 font-mono text-sm font-bold text-[#f9be4b]">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {player.name}
                </span>
                {player.isWinner ? (
                  <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#42d1b1]">
                    Winner
                  </span>
                ) : null}
                <span className="min-w-12 text-right font-mono text-xl font-bold text-[#f9be4b]">
                  {player.score ?? "—"}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-5 text-sm text-[#898997]">
            No players are listed for this live game.
          </p>
        )}
      </section>
      <button
        type="button"
        onClick={() => void refresh()}
        className="mt-4 rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-[#c2c0c0] hover:border-[#42d1b1]/40"
        data-testid="button-refresh-live-leaderboard"
      >
        Refresh now
      </button>
    </section>
  );
}
