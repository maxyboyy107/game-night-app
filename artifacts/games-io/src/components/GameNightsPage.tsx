<<<<<<< HEAD
import { useMemo, useState } from "react";
import {
  Archive,
  Check,
  ChevronDown,
  CircleHelp,
  Copy,
  Gamepad2,
  Plus,
  Shield,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { Link } from "wouter";
import type { Game } from "../data/games";
import { useAppAuth } from "../contexts/AppAuthContext";
import { useGameNight } from "../contexts/GameNightContext";
import type { CatalogState } from "../data/catalog";
import { supabaseConfigError } from "../lib/supabase";

type Props = {
  catalog: CatalogState;
};

function playerCountSupported(game: Game, count: number): boolean {
  const values = (game.players.match(/\d+/g) || []).map(Number);
  if (!values.length) return count >= 2;
  if (/\bor\b|,/.test(game.players.toLowerCase())) {
    return values.includes(count);
  }
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  return count >= minimum && count <= maximum;
}

function ActionMessage({
  children,
  error = false,
}: {
  children: string;
  error?: boolean;
}) {
  return (
    <p
      className={`mt-3 text-sm ${error ? "text-[#ff9b90]" : "text-[#42d1b1]"}`}
      role={error ? "alert" : "status"}
    >
      {children}
    </p>
  );
}

export function GameNightsPage({ catalog }: Props) {
  const { user, authMode } = useAppAuth();
  const night = useGameNight();
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [profileName, setProfileName] = useState("");
  const [ruleTitle, setRuleTitle] = useState("");
  const [ruleBody, setRuleBody] = useState("");
  const [localTitle, setLocalTitle] = useState("");
  const [localPlayers, setLocalPlayers] = useState("2–4 players");
  const [localDescription, setLocalDescription] = useState("");
  const [inventoryName, setInventoryName] = useState("");
  const [inventoryGameSlug, setInventoryGameSlug] = useState("");
  const [inventoryDescription, setInventoryDescription] = useState("");
  const [inventoryFile, setInventoryFile] = useState<File>();
  const [playerCount, setPlayerCount] = useState(4);
  const [inventoryOnly, setInventoryOnly] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedNight =
    night.gameNights.find((item) => item.id === night.currentNightId) || null;
  const availableGames = useMemo(() => {
    const globalGames = catalog.games.filter((game) =>
      night.enabledGames.some((enabled) => enabled.gameSlug === game.slug),
    );
    const localGames = night.localGames.map((item) => item.game);
    return [...globalGames, ...localGames];
  }, [catalog.games, night.enabledGames, night.localGames]);
  const pickerGames = availableGames.filter(
    (game) =>
      playerCountSupported(game, playerCount) &&
      (!inventoryOnly ||
        night.inventory.some((item) => item.gameSlug === game.slug)),
  );

  const runAction = async (action: () => Promise<void>, success?: string) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (success) setNotice(success);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "That Game Night change could not be saved.",
      );
=======
import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Gamepad2, Plus, Shield, Sparkles, Trash2, Users } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import {
  createGameNight,
  createGameNightLocalGame,
  createGameNightProfile,
  createHistoricalGame,
  deleteGameNightLocalGame,
  inviteToGameNight,
  joinGameNight,
  removeGameNightGame,
  saveGameNightHouseRules,
  saveGameNightGame,
  updateGameNightMembership,
  updateGameNightProfile,
} from '@workspace/api-client-react';
import type { GameNightLocalGame, GameNightProfile, GameNightVariationNode, ScorekeeperMode } from '@workspace/api-client-react';
import type { Game, InventoryItem } from '../data/catalog';
import { useGameNight } from '../contexts/GameNightContext';
import { localGameToGuide } from '../lib/gameNightGame';

type PastPlayerDraft = { name: string; profileId: string; score: string; winner: boolean };

function gamePlayerCountFits(label: string, count: number) {
  const exact = label.match(/(\d+)\s+or\s+(\d+)/i);
  if (exact) return count === Number(exact[1]) || count === Number(exact[2]);
  const values = label.match(/\d+/g)?.map(Number) || [];
  if (!values.length) return true;
  const minimum = values[0];
  const maximum = values.length > 1 ? values[1] : minimum;
  return count >= minimum && count <= maximum;
}

function gameOption(game: Game, local = false) {
  return { ...game, isLocal: local };
}

export function GameNightsPage({
  gameNightId,
  games,
  inventory,
  onOpenGame,
}: {
  gameNightId?: string;
  games: Game[];
  inventory: Record<string, InventoryItem[]>;
  onOpenGame: (slug: string) => void;
}) {
  const [, setLocation] = useLocation();
  const { gameNights, invitations, selectedId, selected, loading, error, selectGameNight, refreshGameNights } = useGameNight();
  const [name, setName] = useState('');
  const [accessMode, setAccessMode] = useState<'public' | 'invitational' | 'private'>('public');
  const [joinCode, setJoinCode] = useState('');
  const [inviteUsername, setInviteUsername] = useState('');
  const [profileName, setProfileName] = useState('');
  const [editingProfileId, setEditingProfileId] = useState('');
  const [editingProfileName, setEditingProfileName] = useState('');
  const [localTitle, setLocalTitle] = useState('');
  const [localDescription, setLocalDescription] = useState('');
  const [localMinPlayers, setLocalMinPlayers] = useState(2);
  const [localMaxPlayers, setLocalMaxPlayers] = useState(8);
  const [localRules, setLocalRules] = useState('');
  const [localVariations, setLocalVariations] = useState('');
  const [localModeName, setLocalModeName] = useState('Points game');
  const [localModeStrategy, setLocalModeStrategy] = useState<'points' | 'winner' | 'first_to'>('points');
  const [localModeDirection, setLocalModeDirection] = useState<'highest' | 'lowest'>('highest');
  const [localTargetScore, setLocalTargetScore] = useState(10);
  const [curatedGameSlug, setCuratedGameSlug] = useState('');
  const [variationTree, setVariationTree] = useState<GameNightVariationNode[]>([]);
  const [newVariationRoot, setNewVariationRoot] = useState('');
  const [newVariationChild, setNewVariationChild] = useState('');
  const [variationParentIndex, setVariationParentIndex] = useState(0);
  const [ruleGameSlug, setRuleGameSlug] = useState('');
  const [houseRulesText, setHouseRulesText] = useState('');
  const [houseVariation, setHouseVariation] = useState('');
  const [rulesVersion, setRulesVersion] = useState('1.0');
  const [playingProfileIds, setPlayingProfileIds] = useState<string[]>([]);
  const [pickedGame, setPickedGame] = useState('');
  const [showPastGameForm, setShowPastGameForm] = useState(false);
  const [pastGameSlug, setPastGameSlug] = useState('');
  const [pastModeId, setPastModeId] = useState('');
  const [pastVariation, setPastVariation] = useState('');
  const [pastDate, setPastDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pastNote, setPastNote] = useState('');
  const [pastPlayers, setPastPlayers] = useState<PastPlayerDraft[]>([
    { name: '', profileId: '', score: '0', winner: false },
    { name: '', profileId: '', score: '0', winner: false },
  ]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (gameNightId && selectedId !== gameNightId) void selectGameNight(gameNightId);
  }, [gameNightId, selectedId, selectGameNight]);

  const current = selected && (!gameNightId || selected.night.id === gameNightId) ? selected : undefined;
  const isHost = current?.night.role === 'host';
  const activeProfiles = current?.profiles.filter((profile) => profile.isActive) || [];
  const localGames = current?.localGames || [];
  const allGameOptions = useMemo(() => [
    ...games.map((game) => gameOption(game)),
    ...localGames.map((local) => gameOption(localGameToGuide(local), true)),
  ], [games, localGames]);
  const pastGame = allGameOptions.find((game) => game.slug === pastGameSlug);
  const pastMode = pastGame?.scorekeeperModes?.find((mode) => mode.id === pastModeId) || pastGame?.scorekeeperModes?.[0];
  const houseRuleGames = allGameOptions;
  const curatedGame = allGameOptions.find((game) => game.slug === curatedGameSlug);

  useEffect(() => {
    if (!ruleGameSlug && houseRuleGames.length) setRuleGameSlug(houseRuleGames[0].slug);
  }, [houseRuleGames, ruleGameSlug]);

  useEffect(() => {
    if (!curatedGameSlug && allGameOptions.length) setCuratedGameSlug(allGameOptions[0].slug);
  }, [allGameOptions, curatedGameSlug]);

  useEffect(() => {
    if (!curatedGame) return;
    const saved = current?.selectedGames.find((item) => item.gameSlug === curatedGame.slug);
    setVariationTree(saved?.variationTree || curatedGame.variations?.map((name) => ({ name, children: [] })) || []);
    setVariationParentIndex(0);
  }, [current?.night.id, current?.selectedGames, curatedGame]);

  useEffect(() => {
    const saved = current?.houseRules.find((rule) => rule.gameSlug === ruleGameSlug);
    setHouseRulesText(saved?.rulesText || '');
    setHouseVariation(saved?.variation || '');
    setRulesVersion(saved?.rulesVersion || '1.0');
  }, [current, ruleGameSlug]);

  useEffect(() => {
    if (pastGame && !pastGame.scorekeeperModes?.some((mode) => mode.id === pastModeId)) {
      setPastModeId(pastGame.scorekeeperModes?.[0]?.id || 'points');
      setPastVariation('');
    }
  }, [pastGame, pastModeId]);

  useEffect(() => {
    if (!playingProfileIds.length && activeProfiles.length) {
      setPlayingProfileIds(activeProfiles.slice(0, Math.min(2, activeProfiles.length)).map((profile) => profile.id));
    }
  }, [activeProfiles, playingProfileIds.length]);

  const runAction = async (action: () => Promise<void>, success?: string) => {
    setBusy(true);
    setLocalError('');
    setMessage('');
    try {
      await action();
      if (success) setMessage(success);
    } catch {
      setLocalError('That change could not be saved. Check the details and try again.');
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33
    } finally {
      setBusy(false);
    }
  };

<<<<<<< HEAD
  const createNight = () =>
    runAction(async () => {
      const created = await night.createGameNight(name);
      setName("");
      setNotice(`Created ${created.name}. Join code: ${created.joinCode}`);
    });

  const joinNight = () =>
    runAction(async () => {
      const joined = await night.joinGameNight(joinCode);
      setJoinCode("");
      setNotice(`Joined ${joined.name}.`);
    });

  const addProfile = () =>
    runAction(async () => {
      await night.addFamilyProfile(profileName);
      setProfileName("");
      setNotice("Family profile added.");
    });

  const addRule = () =>
    runAction(async () => {
      await night.addHouseRule({ title: ruleTitle, body: ruleBody });
      setRuleTitle("");
      setRuleBody("");
      setNotice("Family rule saved.");
    });

  const addLocalGame = () =>
    runAction(async () => {
      const title = localTitle.trim();
      if (!title) throw new Error("Enter a title for the local game.");
      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      await night.addLocalGame({
        slug,
        title,
        alternateNames: [],
        categorySlugs: [],
        eyebrow: "Family-made game",
        description:
          localDescription.trim() || `A local game for ${selectedNight?.name}.`,
        players: localPlayers,
        setup: "As needed",
        age: "All ages",
        duration: "Flexible",
        equipment: [],
        objective: localDescription.trim() || `Play ${title} together.`,
        rules: ["Agree on the rules before the first round."],
        accent: "#42d1b1",
        icon: title.slice(0, 1).toUpperCase() || "L",
        scorekeeperModes: [
          {
            id: "points",
            name: "Points game",
            strategy: "points",
            direction: "highest",
          },
          { id: "winner", name: "Who won?", strategy: "winner" },
        ],
        variations: [],
      });
      setLocalTitle("");
      setLocalDescription("");
      setNotice("Local game created.");
    });

  const addInventory = () =>
    runAction(async () => {
      if (!inventoryGameSlug) throw new Error("Choose a game for this item.");
      let imageUrl: string | null = null;
      if (inventoryFile) imageUrl = await night.uploadAsset(inventoryFile);
      await night.addInventoryItem({
        gameSlug: inventoryGameSlug,
        name: inventoryName,
        description: inventoryDescription,
        imageUrl,
      });
      setInventoryName("");
      setInventoryDescription("");
      setInventoryFile(undefined);
      setNotice("Inventory item saved.");
    });

  const copyJoinCode = async () => {
    if (!selectedNight) return;
    try {
      await navigator.clipboard.writeText(selectedNight.joinCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch (cause) {
      console.error("Game Night join code could not be copied.", cause);
      setError(
        "Clipboard access is unavailable. Select and copy the code manually.",
      );
    }
  };

  if (!user) {
    return (
      <section
        className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center"
        data-testid="page-game-nights-signed-out"
      >
        <Users className="text-[#42d1b1]" size={30} />
        <h1 className="mt-5 text-3xl font-semibold tracking-[-0.06em]">
          Game Night starts with your people.
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#898997]">
          Sign in to create a persistent Game Night, or join your family with a
          four-letter code.
        </p>
        <Link
          href="/sign-in"
          className="mt-6 rounded-xl bg-[#f9be4b] px-5 py-3 text-sm font-bold text-[#171821]"
        >
          Sign in
        </Link>
      </section>
    );
  }

  return (
    <section
      className="page-enter mx-auto max-w-[1180px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14"
      data-testid="page-game-nights"
    >
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#42d1b1]">
            Across the table
          </p>
          <h1 className="mt-3 text-5xl font-semibold tracking-[-0.08em] sm:text-6xl">
            Game Nights
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-6 text-[#a2a2ae]">
            A shared home for family profiles, the games you have ready, house
            rules, and every score.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-2 self-start rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold text-[#c2c0c0] hover:border-[#f9be4b]/40 hover:text-[#f9be4b] sm:self-auto"
        >
          <Gamepad2 size={16} /> Browse global guides
        </Link>
      </div>

      {supabaseConfigError ? (
        <ActionMessage error>{supabaseConfigError}</ActionMessage>
      ) : null}
      {!night.isConfigured && authMode === "local" && (
        <p className="mt-5 rounded-xl border border-[#f9be4b]/20 bg-[#302718]/25 px-4 py-3 text-xs leading-5 text-[#c2c0c0]">
          Local mode: Game Nights and join codes are stored in this browser
          only. Configure Supabase to share them across devices.
        </p>
      )}
      {night.error && <ActionMessage error>{night.error}</ActionMessage>}
      {error && <ActionMessage error>{error}</ActionMessage>}
      {notice && <ActionMessage>{notice}</ActionMessage>}

      {night.isLoading ? (
        <div
          className="mt-8 h-40 animate-pulse rounded-3xl bg-white/[0.05]"
          role="status"
        >
          Loading Game Nights…
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-3 lg:grid-cols-2">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void createNight();
              }}
              className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#f9be4b]">
                Host a new table
              </p>
              <h2 className="mt-2 text-xl font-semibold">Start a Game Night</h2>
              <div className="mt-4 flex gap-2">
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={80}
                  placeholder="Family Game Night"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#f9be4b]/50"
                  aria-label="Game Night name"
                  data-testid="input-create-game-night-name"
                />
                <button
                  type="submit"
                  disabled={busy || !name.trim()}
                  className="flex items-center gap-2 rounded-xl bg-[#f9be4b] px-4 text-sm font-bold text-[#171821] disabled:opacity-45"
                  data-testid="button-create-game-night"
                >
                  <Plus size={15} /> Create
                </button>
              </div>
              <p className="mt-3 text-xs text-[#898997]">
                New Game Nights start with an empty game shelf. Add only what
                your family wants to play.
              </p>
            </form>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void joinNight();
              }}
              className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6"
            >
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#42d1b1]">
                Already have a code?
              </p>
              <h2 className="mt-2 text-xl font-semibold">Join a Game Night</h2>
              <div className="mt-4 flex gap-2">
                <input
                  value={joinCode}
                  onChange={(event) =>
                    setJoinCode(
                      event.target.value
                        .toUpperCase()
                        .replace(/[^A-Z]/g, "")
                        .slice(0, 4),
                    )
                  }
                  maxLength={4}
                  placeholder="CCLV"
                  className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-[#12131a] px-3 font-mono text-lg font-bold uppercase tracking-[0.2em] outline-none focus:border-[#42d1b1]/50"
                  aria-label="Four-letter join code"
                  data-testid="input-join-game-night-code"
                />
                <button
                  type="submit"
                  disabled={busy || joinCode.length !== 4}
                  className="rounded-xl border border-[#42d1b1]/40 px-4 text-sm font-bold text-[#42d1b1] disabled:opacity-45"
                  data-testid="button-join-game-night"
                >
                  Join
                </button>
              </div>
              <p className="mt-3 text-xs text-[#898997]">
                Ask the host for their four-letter code.
              </p>
            </form>
          </div>

          {night.gameNights.length > 0 && (
            <div className="mt-8">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-[#777984]">
                  Your Game Nights
                </h2>
                <span className="font-mono text-[10px] text-[#777984]">
                  {night.gameNights.length} joined
                </span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {night.gameNights.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      void runAction(() => night.selectGameNight(item.id))
                    }
                    className={`rounded-2xl border p-4 text-left transition-colors ${selectedNight?.id === item.id ? "border-[#f9be4b]/40 bg-[#302718]/35" : "border-white/[0.09] bg-[#171821]/70 hover:border-white/20"}`}
                    data-testid={`button-select-game-night-${item.id}`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="truncate font-semibold">
                        {item.name}
                      </span>
                      <span
                        className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] ${item.role === "host" ? "bg-[#f9be4b]/10 text-[#f9be4b]" : "bg-[#42d1b1]/10 text-[#42d1b1]"}`}
                      >
                        {item.role}
                      </span>
                    </span>
                    <span className="mt-2 block font-mono text-xs tracking-[0.18em] text-[#898997]">
                      {item.joinCode}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedNight ? (
            <div className="mt-10">
              <div className="flex flex-col justify-between gap-4 rounded-3xl border border-[#f9be4b]/20 bg-[#302718]/25 p-5 sm:flex-row sm:items-center sm:p-7">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f9be4b]">
                      Current Game Night
                    </p>
                    {night.isHost ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f9be4b]/10 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#f9be4b]">
                        <Shield size={11} /> Host
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 text-3xl font-semibold tracking-[-0.06em]">
                    {selectedNight.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void copyJoinCode()}
                  className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-white/10 bg-[#171821]/70 px-4 py-3 font-mono text-sm font-bold tracking-[0.18em] hover:border-[#f9be4b]/40 sm:self-auto"
                  data-testid="button-copy-game-night-code"
                >
                  {copied ? (
                    <Check size={15} className="text-[#42d1b1]" />
                  ) : (
                    <Copy size={15} className="text-[#f9be4b]" />
                  )}
                  {selectedNight.joinCode}
                  <span className="font-sans text-xs font-semibold tracking-normal text-[#898997]">
                    {copied ? "Copied" : "Copy code"}
                  </span>
                </button>
              </div>

              {night.isHost ? (
                <div className="mt-7 grid gap-4 lg:grid-cols-2">
                  <section
                    className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5"
                    data-testid="section-host-enabled-games"
                  >
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">
                      Host panel · global catalog
                    </p>
                    <h3 className="mt-2 text-xl font-semibold">
                      Choose the game shelf
                    </h3>
                    <p className="mt-2 text-xs leading-5 text-[#898997]">
                      Select global games and any variations this family uses.
                      This shelf starts empty by design.
                    </p>
                    <div className="mt-4 max-h-[440px] space-y-2 overflow-y-auto pr-1">
                      {catalog.games.map((game) => {
                        const enabled = night.enabledGames.find(
                          (item) => item.gameSlug === game.slug,
                        );
                        return (
                          <article
                            key={game.slug}
                            className="rounded-xl border border-white/[0.07] bg-[#12131a] p-3"
                            data-testid={`row-host-game-${game.slug}`}
                          >
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(async () =>
                                    enabled
                                      ? night.removeGame(game.slug)
                                      : night.enableGame(game.slug, []),
                                  )
                                }
                                aria-label={`${enabled ? "Remove" : "Add"} ${game.title}`}
                                className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${enabled ? "bg-[#42d1b1]/15 text-[#42d1b1]" : "border border-white/10 text-[#898997]"}`}
                                data-testid={`button-toggle-host-game-${game.slug}`}
                              >
                                {enabled ? (
                                  <Check size={15} />
                                ) : (
                                  <Plus size={15} />
                                )}
                              </button>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-semibold">
                                  {game.title}
                                </p>
                                <p className="truncate text-xs text-[#777984]">
                                  {game.players} ·{" "}
                                  {game.variations?.length || 0} variations
                                </p>
                              </div>
                              {game.variations?.length ? (
                                <ChevronDown
                                  size={15}
                                  className="text-[#777984]"
                                />
                              ) : null}
                            </div>
                            {enabled && game.variations?.length ? (
                              <div className="mt-3 flex flex-wrap gap-2 border-t border-white/[0.07] pt-3">
                                {game.variations.map((variation) => {
                                  const checked =
                                    enabled.variations.includes(variation);
                                  return (
                                    <button
                                      key={variation}
                                      type="button"
                                      onClick={() =>
                                        void runAction(() =>
                                          night.enableGame(
                                            game.slug,
                                            checked
                                              ? enabled.variations.filter(
                                                  (item) => item !== variation,
                                                )
                                              : [
                                                  ...enabled.variations,
                                                  variation,
                                                ],
                                          ),
                                        )
                                      }
                                      className={`rounded-full border px-2.5 py-1.5 text-[10px] ${checked ? "border-[#42d1b1]/40 bg-[#42d1b1]/10 text-[#42d1b1]" : "border-white/10 text-[#898997]"}`}
                                      data-testid={`button-host-variation-${game.slug}-${variation}`}
                                    >
                                      {variation}
                                    </button>
                                  );
                                })}
                              </div>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                    <div className="mt-4 border-t border-white/[0.07] pt-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#777984]">
                        Local games
                      </p>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <input
                          value={localTitle}
                          onChange={(event) =>
                            setLocalTitle(event.target.value)
                          }
                          placeholder="Game name"
                          maxLength={80}
                          className="h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#42d1b1]/50"
                          aria-label="Local game title"
                          data-testid="input-local-game-title"
                        />
                        <input
                          value={localPlayers}
                          onChange={(event) =>
                            setLocalPlayers(event.target.value)
                          }
                          placeholder="2–4 players"
                          maxLength={40}
                          className="h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#42d1b1]/50"
                          aria-label="Local game player count"
                          data-testid="input-local-game-players"
                        />
                        <input
                          value={localDescription}
                          onChange={(event) =>
                            setLocalDescription(event.target.value)
                          }
                          placeholder="How do you play?"
                          maxLength={300}
                          className="h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#42d1b1]/50 sm:col-span-2"
                          aria-label="Local game description"
                          data-testid="input-local-game-description"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void addLocalGame()}
                        disabled={busy || !localTitle.trim()}
                        className="mt-2 inline-flex items-center gap-2 rounded-lg border border-[#42d1b1]/30 px-3 py-2 text-xs font-bold text-[#42d1b1] disabled:opacity-45"
                        data-testid="button-add-local-game"
                      >
                        <Plus size={13} /> Create local game
                      </button>
                      {night.localGames.length ? (
                        <p className="mt-2 text-xs text-[#898997]">
                          This family’s games:{" "}
                          {night.localGames
                            .map((item) => item.game.title)
                            .join(", ")}
                        </p>
                      ) : null}
                    </div>
                  </section>

                  <div className="space-y-4">
                    <section
                      className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5"
                      data-testid="section-host-family-profiles"
                    >
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">
                        Family profiles
                      </p>
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void addProfile();
                        }}
                        className="mt-3 flex gap-2"
                      >
                        <input
                          value={profileName}
                          onChange={(event) =>
                            setProfileName(event.target.value)
                          }
                          placeholder="Add a player"
                          maxLength={32}
                          className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#42d1b1]/50"
                          aria-label="New family profile"
                          data-testid="input-game-night-profile-name"
                        />
                        <button
                          type="submit"
                          disabled={busy || !profileName.trim()}
                          className="rounded-lg bg-[#42d1b1] px-3 text-sm font-bold text-[#101918] disabled:opacity-45"
                          data-testid="button-add-game-night-profile"
                        >
                          <Plus size={15} />
                        </button>
                      </form>
                      <div className="mt-3 space-y-2">
                        {night.familyProfiles.length ? (
                          night.familyProfiles.map((profile) => (
                            <div
                              key={profile.id}
                              className="flex items-center gap-2 rounded-lg bg-[#12131a] px-3 py-2"
                              data-testid={`row-game-night-profile-${profile.id}`}
                            >
                              <label className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                                <input
                                  type="checkbox"
                                  checked={night.activePlayerIds.includes(
                                    profile.id,
                                  )}
                                  disabled={!profile.isActive}
                                  onChange={(event) =>
                                    night.setActivePlayers(
                                      event.target.checked
                                        ? [...night.activePlayerIds, profile.id]
                                        : night.activePlayerIds.filter(
                                            (id) => id !== profile.id,
                                          ),
                                    )
                                  }
                                  className="accent-[#42d1b1]"
                                  aria-label={`Select ${profile.name} as an active player`}
                                  data-testid={`checkbox-active-player-${profile.id}`}
                                />
                                <span
                                  className={`truncate ${profile.isActive ? "" : "text-[#777984] line-through"}`}
                                >
                                  {profile.name}
                                </span>
                              </label>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void runAction(() =>
                                    night.updateFamilyProfile(profile.id, {
                                      isActive: !profile.isActive,
                                    }),
                                  )
                                }
                                className="rounded-md border border-white/10 px-2 py-1 text-[10px] text-[#898997] hover:text-[#f7f0e4]"
                                data-testid={`button-archive-game-night-profile-${profile.id}`}
                              >
                                {profile.isActive ? "Archive" : "Restore"}
                              </button>
                            </div>
                          ))
                        ) : (
                          <p className="rounded-lg border border-dashed border-white/10 px-3 py-4 text-center text-xs text-[#898997]">
                            Add profiles, then select who is at tonight’s table.
                          </p>
                        )}
                      </div>
                      <p className="mt-3 text-[10px] text-[#777984]">
                        Selected active players: {night.activePlayerIds.length}
                      </p>
                    </section>

                    <section
                      className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5"
                      data-testid="section-family-rules"
                    >
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#e9a4cc]">
                        Family Rules
                      </p>
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void addRule();
                        }}
                        className="mt-3 space-y-2"
                      >
                        <input
                          value={ruleTitle}
                          onChange={(event) => setRuleTitle(event.target.value)}
                          placeholder="Rule title"
                          maxLength={100}
                          className="h-10 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#e9a4cc]/50"
                          aria-label="Family rule title"
                          data-testid="input-family-rule-title"
                        />
                        <textarea
                          value={ruleBody}
                          onChange={(event) => setRuleBody(event.target.value)}
                          placeholder="What should everyone remember?"
                          maxLength={5000}
                          className="min-h-20 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 py-2 text-sm outline-none focus:border-[#e9a4cc]/50"
                          aria-label="Family rule details"
                          data-testid="input-family-rule-body"
                        />
                        <button
                          type="submit"
                          disabled={
                            busy || !ruleTitle.trim() || !ruleBody.trim()
                          }
                          className="rounded-lg border border-[#e9a4cc]/30 px-3 py-2 text-xs font-bold text-[#e9a4cc] disabled:opacity-45"
                          data-testid="button-add-family-rule"
                        >
                          <Plus size={13} className="mr-1 inline" /> Add House
                          Rule
                        </button>
                      </form>
                      {night.houseRules.map((rule) => (
                        <article
                          key={rule.id}
                          className="mt-3 rounded-lg border border-[#e9a4cc]/15 bg-[#e9a4cc]/[0.04] p-3"
                        >
                          <span className="rounded-full bg-[#e9a4cc]/10 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#e9a4cc]">
                            House Rules
                          </span>
                          <h4 className="mt-2 text-sm font-semibold">
                            {rule.title}
                          </h4>
                          <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-[#a2a2ae]">
                            {rule.body}
                          </p>
                        </article>
                      ))}
                    </section>

                    <section
                      className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5"
                      data-testid="section-game-night-inventory"
                    >
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f9be4b]">
                        Game Night inventory
                      </p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <select
                          value={inventoryGameSlug}
                          onChange={(event) =>
                            setInventoryGameSlug(event.target.value)
                          }
                          className="h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm"
                          aria-label="Inventory game"
                          data-testid="select-inventory-game"
                        >
                          <option value="">Choose game</option>
                          {availableGames.map((game) => (
                            <option key={game.slug} value={game.slug}>
                              {game.title}
                            </option>
                          ))}
                        </select>
                        <input
                          value={inventoryName}
                          onChange={(event) =>
                            setInventoryName(event.target.value)
                          }
                          placeholder="Item name"
                          maxLength={120}
                          className="h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm"
                          aria-label="Inventory item name"
                          data-testid="input-inventory-item-name"
                        />
                        <input
                          value={inventoryDescription}
                          onChange={(event) =>
                            setInventoryDescription(event.target.value)
                          }
                          placeholder="Notes (optional)"
                          maxLength={500}
                          className="h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm sm:col-span-2"
                          aria-label="Inventory item description"
                          data-testid="input-inventory-item-description"
                        />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(event) =>
                            setInventoryFile(event.target.files?.[0])
                          }
                          className="text-xs text-[#898997] file:mr-2 file:rounded-md file:border-0 file:bg-white/10 file:px-2 file:py-1.5 file:text-xs file:text-[#c2c0c0] sm:col-span-2"
                          aria-label="Inventory item photo"
                          data-testid="input-inventory-image"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => void addInventory()}
                        disabled={busy || !inventoryName.trim()}
                        className="mt-2 rounded-lg border border-[#f9be4b]/30 px-3 py-2 text-xs font-bold text-[#f9be4b] disabled:opacity-45"
                        data-testid="button-add-inventory-item"
                      >
                        <Plus size={13} className="mr-1 inline" /> Add item
                      </button>
                      {night.inventory.length ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {night.inventory.map((item) => (
                            <span
                              key={item.id}
                              className="inline-flex items-center gap-2 rounded-full border border-white/10 px-3 py-1.5 text-xs text-[#c2c0c0]"
                            >
                              {item.name}
                              <button
                                type="button"
                                onClick={() =>
                                  void runAction(() =>
                                    night.removeInventoryItem(item.id),
                                  )
                                }
                                aria-label={`Remove ${item.name}`}
                                className="text-[#777984] hover:text-[#ff9b90]"
                              >
                                <X size={12} />
                              </button>
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </section>
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821]/65 p-5 text-sm text-[#a2a2ae]">
                  You’re a member of this Game Night. The host manages family
                  profiles, the game shelf, and house rules.
                </div>
              )}

              <div className="mt-7 grid gap-4 lg:grid-cols-[.8fr_1.2fr]">
                <section
                  className="rounded-2xl border border-[#42d1b1]/20 bg-[#12201e]/35 p-5"
                  data-testid="section-what-should-we-play"
                >
                  <div className="flex items-start gap-3">
                    <Sparkles size={18} className="mt-0.5 text-[#42d1b1]" />
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">
                        Table picker
                      </p>
                      <h3 className="mt-1 text-xl font-semibold">
                        What should we play?
                      </h3>
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-3">
                    <label className="flex-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#898997]">
                      Players
                      <select
                        value={playerCount}
                        onChange={(event) =>
                          setPlayerCount(Number(event.target.value))
                        }
                        className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm text-[#f7f0e4]"
                        aria-label="Picker player count"
                        data-testid="select-picker-player-count"
                      >
                        {Array.from({ length: 8 }, (_, index) => index + 1).map(
                          (count) => (
                            <option key={count} value={count}>
                              {count} players
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <label className="mt-5 flex items-center gap-2 text-xs text-[#a2a2ae]">
                      <input
                        type="checkbox"
                        checked={inventoryOnly}
                        onChange={(event) =>
                          setInventoryOnly(event.target.checked)
                        }
                        className="accent-[#42d1b1]"
                        data-testid="checkbox-picker-inventory-only"
                      />{" "}
                      Have inventory
                    </label>
                  </div>
                  <div className="mt-4 space-y-2">
                    {pickerGames.length ? (
                      pickerGames.map((game) => (
                        <Link
                          key={game.slug}
                          href={`/game/${game.slug}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#12131a] p-3 hover:border-[#42d1b1]/30"
                          data-testid={`link-picker-game-${game.slug}`}
                        >
                          <span>
                            <span className="block text-sm font-semibold">
                              {game.title}
                            </span>
                            <span className="mt-1 block text-[10px] text-[#777984]">
                              {game.players}
                              {night.inventory.some(
                                (item) => item.gameSlug === game.slug,
                              )
                                ? " · in inventory"
                                : ""}
                            </span>
                          </span>
                          <Gamepad2
                            size={16}
                            className="shrink-0 text-[#42d1b1]"
                          />
                        </Link>
                      ))
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/10 px-3 py-5 text-center text-xs text-[#898997]">
                        {inventoryOnly
                          ? "No selected games match that player count and inventory filter."
                          : "Add games to this Game Night’s shelf to get recommendations."}
                      </div>
                    )}
                  </div>
                </section>

                <section
                  className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5"
                  data-testid="section-game-night-timeline"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f9be4b]">
                        The family ledger
                      </p>
                      <h3 className="mt-1 text-xl font-semibold">
                        Game Night timeline
                      </h3>
                    </div>
                    <span className="rounded-full border border-white/10 px-2.5 py-1 text-[9px] font-bold uppercase tracking-[0.12em] text-[#898997]">
                      {night.timeline.length} entries
                    </span>
                  </div>
                  <div className="mt-4 space-y-2">
                    {night.timeline.length ? (
                      night.timeline.map((match) => {
                        const winners = match.players
                          .filter((player) => player.isWinner)
                          .map((player) => player.name);
                        return (
                          <article
                            key={match.id}
                            className="rounded-xl border border-white/[0.07] bg-[#12131a] p-3"
                            data-testid={`row-game-night-timeline-${match.id}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-sm font-semibold">
                                {match.gameTitle}
                              </h4>
                              <span
                                className={`rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-[0.12em] ${match.source === "live" ? "bg-[#42d1b1]/10 text-[#42d1b1]" : "bg-[#e9a4cc]/10 text-[#e9a4cc]"}`}
                              >
                                {match.source === "live"
                                  ? "Live scorekeeper"
                                  : "Offline log"}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#898997]">
                              {new Date(match.playedAt).toLocaleDateString()} ·{" "}
                              {match.modeName} ·{" "}
                              {match.players
                                .map((player) => player.name)
                                .join(", ")}
                            </p>
                            <p className="mt-2 text-xs text-[#c2c0c0]">
                              {winners.length
                                ? `${winners.join(", ")} won`
                                : match.players
                                    .map(
                                      (player) =>
                                        `${player.name}: ${player.score ?? "—"}`,
                                    )
                                    .join(" · ")}
                              {match.variation ? ` · ${match.variation}` : ""}
                            </p>
                            {match.note ? (
                              <p className="mt-1 text-xs text-[#777984]">
                                {match.note}
                              </p>
                            ) : null}
                          </article>
                        );
                      })
                    ) : (
                      <div className="rounded-xl border border-dashed border-white/10 px-4 py-10 text-center">
                        <CircleHelp
                          className="mx-auto text-[#777984]"
                          size={20}
                        />
                        <p className="mt-3 text-sm font-semibold">
                          The timeline is ready.
                        </p>
                        <p className="mt-1 text-xs text-[#898997]">
                          Live results and manually logged games will show up
                          here.
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-[#171821]/35 px-5 py-10 text-center">
              <Archive className="mx-auto text-[#777984]" size={22} />
              <p className="mt-3 text-sm font-semibold">
                No Game Night selected yet.
              </p>
              <p className="mt-1 text-xs text-[#898997]">
                Create one or join with a host’s four-letter code. The new game
                shelf will be empty.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
=======
  const createNight = () => runAction(async () => {
    if (!name.trim()) throw new Error('A name is required.');
    const created = await createGameNight({ name: name.trim(), accessMode });
    setName('');
    await refreshGameNights(created.id);
    setLocation(`/game-nights/${created.id}`);
  });

  const joinNight = () => runAction(async () => {
    const result = await joinGameNight({ code: joinCode.trim().toUpperCase() });
    setJoinCode('');
    if (result.status === 'joined' || result.status === 'already_member') {
      await refreshGameNights(result.gameNight.id);
      setLocation(`/game-nights/${result.gameNight.id}`);
    } else {
      await refreshGameNights();
      setMessage('Request sent. The host must approve it before you can open the Game Night.');
    }
  });

  const respondToInvite = (gameNightId: string, membershipId: string, action: 'accept' | 'deny') => runAction(async () => {
    await updateGameNightMembership(gameNightId, membershipId, { action });
    await refreshGameNights(gameNightId);
  }, action === 'accept' ? 'Invitation accepted.' : 'Invitation declined.');

  const inviteMember = () => current && runAction(async () => {
    await inviteToGameNight(current.night.id, { username: inviteUsername.trim() });
    setInviteUsername('');
    await refreshGameNights(current.night.id);
  }, 'Invitation sent.');

  const addProfile = () => current && runAction(async () => {
    await createGameNightProfile(current.night.id, { name: profileName.trim() });
    setProfileName('');
    await refreshGameNights(current.night.id);
  }, 'Family profile added.');

  const saveProfile = (profile: GameNightProfile, patch: { name?: string; isActive?: boolean }) => current && runAction(async () => {
    await updateGameNightProfile(current.night.id, profile.id, patch);
    setEditingProfileId('');
    await refreshGameNights(current.night.id);
  }, patch.isActive === false ? 'Profile archived; its game history stays available.' : 'Family profile updated.');

  const respondToRequest = (membershipId: string, action: 'accept' | 'deny' | 'remove') => current && runAction(async () => {
    await updateGameNightMembership(current.night.id, membershipId, { action });
    await refreshGameNights(current.night.id);
  }, action === 'accept' ? 'Player accepted.' : action === 'deny' ? 'Request declined.' : 'Member removed.');

  const addLocalGame = () => current && runAction(async () => {
    if (!localTitle.trim() || localMinPlayers > localMaxPlayers) throw new Error('Enter a title and valid player range.');
    const id = localModeName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'points';
    const mode: ScorekeeperMode = localModeStrategy === 'points'
      ? { id, name: localModeName.trim(), strategy: 'points', direction: localModeDirection }
      : localModeStrategy === 'first_to'
        ? { id, name: localModeName.trim(), strategy: 'first_to', targetScore: localTargetScore }
        : { id, name: localModeName.trim(), strategy: 'winner' };
    await createGameNightLocalGame(current.night.id, {
      title: localTitle.trim(),
      description: localDescription.trim(),
      minPlayers: localMinPlayers,
      maxPlayers: localMaxPlayers,
      rules: localRules.trim(),
      scorekeeperModes: [mode],
      variations: localVariations.split(',').map((value) => value.trim()).filter(Boolean),
    });
    setLocalTitle(''); setLocalDescription(''); setLocalRules(''); setLocalVariations('');
    await refreshGameNights(current.night.id);
  }, 'Local game added to this Game Night.');

  const removeLocalGame = (game: GameNightLocalGame) => current && window.confirm(`Remove ${game.title} from this Game Night? Past results will remain in the timeline.`) && runAction(async () => {
    await deleteGameNightLocalGame(current.night.id, game.id);
    await refreshGameNights(current.night.id);
  }, 'Local game removed.');

  const saveHouseRules = () => current && ruleGameSlug && runAction(async () => {
    await saveGameNightHouseRules(current.night.id, ruleGameSlug, {
      rulesText: houseRulesText.trim() || null,
      variation: houseVariation.trim() || null,
      rulesVersion: rulesVersion.trim() || null,
    });
    await refreshGameNights(current.night.id);
  }, 'House rules and rules version saved.');

  const saveCuratedGame = () => current && curatedGame && runAction(async () => {
    await saveGameNightGame(current.night.id, curatedGame.slug, { variationTree });
    await refreshGameNights(current.night.id);
  }, `${curatedGame.title} added to this Game Night.`);

  const removeCuratedGame = (slug: string) => current && runAction(async () => {
    await removeGameNightGame(current.night.id, slug);
    await refreshGameNights(current.night.id);
  }, 'Game removed from this Game Night.');

  const addVariationRoot = () => {
    const value = newVariationRoot.trim();
    if (!value || variationTree.some((node) => node.name.toLowerCase() === value.toLowerCase())) return;
    setVariationTree((nodes) => [...nodes, { name: value, children: [] }]);
    setNewVariationRoot('');
    setVariationParentIndex(variationTree.length);
  };

  const addVariationChild = () => {
    const value = newVariationChild.trim();
    const parent = variationTree[variationParentIndex];
    if (!value || !parent || parent.children.some((node) => node.name.toLowerCase() === value.toLowerCase())) return;
    setVariationTree((nodes) => nodes.map((node, index) => index === variationParentIndex
      ? { ...node, children: [...node.children, { name: value, children: [] }] }
      : node));
    setNewVariationChild('');
  };

  const eligibleGames = useMemo(() => {
    if (!current || !playingProfileIds.length) return [];
    const count = playingProfileIds.length;
    const selectedSlugs = new Set(current.selectedGames.map((game) => game.gameSlug));
    const global = games.filter((game) => selectedSlugs.has(game.slug) && (inventory[game.slug] || []).length > 0 && gamePlayerCountFits(game.players, count));
    const local = localGames.filter((game) => count >= game.minPlayers && count <= game.maxPlayers).map(localGameToGuide);
    return [...global, ...local];
  }, [current, games, inventory, localGames, playingProfileIds]);

  const pickGame = () => {
    if (!eligibleGames.length) {
      setPickedGame('');
      return;
    }
    const game = eligibleGames[Math.floor(Math.random() * eligibleGames.length)];
    setPickedGame(game.title);
    setMessage('');
  };

  const openPastGameForm = () => {
    setPastGameSlug(allGameOptions[0]?.slug || '');
    setPastModeId(allGameOptions[0]?.scorekeeperModes?.[0]?.id || 'points');
    setPastVariation('');
    setPastDate(new Date().toISOString().slice(0, 10));
    setPastNote('');
    setPastPlayers([
      { name: '', profileId: '', score: '0', winner: false },
      { name: '', profileId: '', score: '0', winner: false },
    ]);
    setShowPastGameForm(true);
  };

  const savePastGame = () => current && pastGame && pastMode && runAction(async () => {
    if (pastPlayers.some((player) => !player.profileId && !player.name.trim())) throw new Error('Name every player or choose a family profile.');
    const numbers = pastPlayers.map((player) => Number(player.score || 0));
    if (pastMode.strategy !== 'winner' && numbers.some((value) => !Number.isSafeInteger(value))) throw new Error('Scores must be whole numbers.');
    const winnerIndex = pastPlayers.findIndex((player) => player.winner);
    if ((pastMode.strategy === 'winner' || pastMode.strategy === 'first_to') && pastPlayers.filter((player) => player.winner).length !== 1) throw new Error('Select exactly one winner.');
    if (pastMode.strategy === 'first_to' && numbers[winnerIndex] < (pastMode.targetScore || 10)) throw new Error(`The winner must have reached ${pastMode.targetScore || 10} points.`);
    const bestScore = pastMode.strategy === 'points'
      ? (pastMode.direction === 'lowest' ? Math.min(...numbers) : Math.max(...numbers))
      : undefined;
    await createHistoricalGame({
      gameNightId: current.night.id,
      gameSlug: pastGame.slug,
      modeId: pastMode.id,
      playedAt: new Date(`${pastDate}T12:00:00`).toISOString(),
      variation: pastVariation || null,
      note: pastNote.trim() || null,
      players: pastPlayers.map((player, index) => ({
        name: player.profileId ? activeProfiles.find((profile) => profile.id === player.profileId)?.name || player.name : player.name.trim(),
        score: pastMode.strategy === 'winner' ? null : numbers[index],
        isYou: false,
        familyMemberId: null,
        gameNightProfileId: player.profileId || null,
        isWinner: pastMode.strategy === 'points' ? numbers[index] === bestScore : player.winner,
      })),
    });
    setShowPastGameForm(false);
    await refreshGameNights(current.night.id);
  }, 'Previous game added to the timeline.');

  if (!gameNightId) {
    return <section className="page-enter mx-auto max-w-[1040px] px-5 pb-20 pt-12 sm:px-8 sm:pt-16" data-testid="page-game-nights">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#42d1b1]">The people at your table</p><h1 className="mt-2 text-4xl font-semibold tracking-[-0.07em] sm:text-5xl">Family Game Nights</h1><p className="mt-3 max-w-xl text-sm leading-6 text-[#898997]">Create a shared group, add family profiles, and keep every table’s history together.</p></div><Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#a2a2ae] hover:text-[#f9be4b]"><ArrowLeft size={15} /> Back to games</Link></div>
      {(error || localError) && <p role="alert" className="mt-5 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.06] px-4 py-3 text-sm text-[#ff9b90]">{localError || error}</p>}
      {message && <p role="status" className="mt-4 text-sm text-[#42d1b1]">{message}</p>}
      {invitations.length > 0 && <section className="mt-8 rounded-2xl border border-[#f9be4b]/20 bg-[#302718]/30 p-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f9be4b]">Invitations</p><div className="mt-3 space-y-2">{invitations.map((invitation) => <div key={invitation.membershipId} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.08] bg-[#171821]/75 p-3"><div className="min-w-0 flex-1"><p className="font-semibold">{invitation.gameNightName}</p><p className="mt-1 text-xs text-[#898997]">Invited by {invitation.hostUsername}</p></div><button type="button" disabled={busy} onClick={() => void respondToInvite(invitation.gameNightId, invitation.membershipId, 'accept')} className="rounded-lg bg-[#f9be4b] px-3 py-2 text-xs font-bold text-[#171821]">Accept</button><button type="button" disabled={busy} onClick={() => void respondToInvite(invitation.gameNightId, invitation.membershipId, 'deny')} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-[#a2a2ae]">Decline</button></div>)}</div></section>}
      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">Start a group</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Create a Game Night</h2><label className="mt-5 block text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Group name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={48} placeholder="The Friday table" className="mt-2 h-11 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm normal-case tracking-normal text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50" /></label><label className="mt-4 block text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Who can join?<select value={accessMode} onChange={(event) => setAccessMode(event.target.value as typeof accessMode)} className="mt-2 h-11 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm normal-case tracking-normal text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50"><option value="public">Public · code joins immediately</option><option value="invitational">Invitational · host approves code requests</option><option value="private">Private · host invites by username</option></select></label><button type="button" disabled={busy || !name.trim()} onClick={() => void createNight()} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#f9be4b] px-4 py-3 text-sm font-bold text-[#171821] disabled:opacity-50"><Plus size={15} /> Create Game Night</button></section>
        <section className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f9be4b]">Join a group</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Enter a four-letter code</h2><p className="mt-2 text-sm leading-6 text-[#898997]">Public nights open immediately. Invitational nights send a request to the host.</p><label className="mt-5 block text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Game Night code<input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} maxLength={4} placeholder="ABCD" className="mt-2 h-12 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 font-mono text-xl uppercase tracking-[0.3em] text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50" /></label><button type="button" disabled={busy || joinCode.length !== 4} onClick={() => void joinNight()} className="mt-5 inline-flex items-center gap-2 rounded-xl border border-[#42d1b1]/30 px-4 py-3 text-sm font-bold text-[#42d1b1] disabled:opacity-50">Continue with code <ArrowRight size={15} /></button></section>
      </div>
      <section className="mt-10 border-t border-white/[0.09] pt-8"><div className="flex items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#777984]">Your groups</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Game Nights you can open</h2></div><button type="button" onClick={() => void refreshGameNights()} className="text-xs font-semibold text-[#f9be4b]">Refresh</button></div>{loading ? <p className="mt-5 text-sm text-[#898997]">Loading Game Nights…</p> : gameNights.length ? <div className="mt-5 grid gap-3 sm:grid-cols-2">{gameNights.map((night) => <article key={night.id} className={`rounded-2xl border p-5 ${selectedId === night.id ? 'border-[#42d1b1]/35 bg-[#12201e]/55' : 'border-white/[0.08] bg-[#171821]/75'}`}><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.13em] text-[#42d1b1]">{night.role} · {night.accessMode}</p><h3 className="mt-2 text-xl font-semibold">{night.name}</h3><p className="mt-1 text-xs text-[#898997]">{night.memberCount} members</p></div><Users className="text-[#42d1b1]" size={18} /></div><div className="mt-4 flex items-center justify-between gap-3">{night.joinCode && <span className="font-mono text-sm font-bold tracking-[0.25em] text-[#f9be4b]">{night.joinCode}</span>}<div className="ml-auto flex gap-2"><button type="button" onClick={() => void selectGameNight(night.id)} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-[#a2a2ae]">Use this group</button><Link href={`/game-nights/${night.id}`} className="rounded-lg bg-[#f9be4b] px-3 py-2 text-xs font-bold text-[#171821]">Open</Link></div></div></article>)}</div> : <div className="mt-5 rounded-2xl border border-dashed border-white/15 px-5 py-8 text-sm text-[#898997]">No Game Nights yet. Create one or join with a code.</div>}</section>
    </section>;
  }

  if (loading && !current) return <section className="mx-auto max-w-[1040px] px-5 py-16 text-sm text-[#898997]" data-testid="status-game-night-loading">Opening Game Night…</section>;
  if (!current) return <section className="mx-auto max-w-[760px] px-5 py-20 text-center"><p className="text-sm text-[#ff9b90]">{localError || error || 'This Game Night is not available to your account.'}</p><Link href="/game-nights" className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#f9be4b]"><ArrowLeft size={15} /> Back to Game Nights</Link></section>;

  return <section className="page-enter mx-auto max-w-[1080px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14" data-testid="page-game-night-detail">
    <div className="mb-7 flex flex-wrap items-center justify-between gap-3"><Link href="/game-nights" className="inline-flex items-center gap-2 text-sm font-semibold text-[#a2a2ae] hover:text-[#f9be4b]"><ArrowLeft size={15} /> All Game Nights</Link><button type="button" onClick={() => void navigator.clipboard?.writeText(current.night.joinCode || '')} disabled={!current.night.joinCode} className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-[#a2a2ae] disabled:opacity-40"><Copy size={13} /> {current.night.joinCode ? `Code ${current.night.joinCode}` : 'Private group'}</button></div>
    <div className="rounded-3xl border border-white/[0.09] bg-[#171821]/85 p-6 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#42d1b1]">{current.night.accessMode} Game Night · {current.night.memberCount} members</p><h1 className="mt-2 text-4xl font-semibold tracking-[-0.07em] sm:text-5xl">{current.night.name}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#898997]">Family profiles, house rules, and game history for this group. {isHost ? 'You are the host.' : 'The host manages membership and rules.'}</p></div>{gameNights.length > 1 && <label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Active table<select value={current.night.id} onChange={(event) => void selectGameNight(event.target.value)} className="mt-2 block h-10 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm normal-case tracking-normal text-[#f7f0e4]">{gameNights.map((night) => <option key={night.id} value={night.id}>{night.name}</option>)}</select></label>}</div></div>
    {(error || localError) && <p role="alert" className="mt-4 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.06] px-4 py-3 text-sm text-[#ff9b90]">{localError || error}</p>}
    {message && <p role="status" className="mt-3 text-sm text-[#42d1b1]">{message}</p>}

    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <section className="rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5"><div className="flex items-center gap-2"><Users size={17} className="text-[#42d1b1]" /><h2 className="text-xl font-semibold">Family profiles</h2></div><p className="mt-2 text-xs leading-5 text-[#898997]">These players appear on this Game Night’s scorekeeper and leaderboard.</p>{isHost && <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void addProfile(); }}><input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={32} placeholder="Add a family profile" className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#f9be4b]/50" /><button type="submit" disabled={busy || !profileName.trim()} className="grid h-10 w-10 place-items-center rounded-lg bg-[#f9be4b] text-[#171821] disabled:opacity-50"><Plus size={15} /></button></form>}<div className="mt-4 space-y-2">{current.profiles.map((profile) => <div key={profile.id} className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#12131a] p-3"><span className={`grid h-8 w-8 place-items-center rounded-lg font-semibold ${profile.isActive ? 'bg-[#42d1b1]/10 text-[#42d1b1]' : 'bg-white/[0.06] text-[#898997]'}`}>{profile.name.slice(0, 1).toUpperCase()}</span>{editingProfileId === profile.id ? <input autoFocus value={editingProfileName} onChange={(event) => setEditingProfileName(event.target.value)} className="h-9 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#171821] px-2 text-sm" /> : <span className="min-w-0 flex-1 truncate text-sm font-semibold">{profile.name}</span>}<span className="text-[10px] uppercase text-[#777984]">{profile.isActive ? 'Active' : 'Archived'}</span>{isHost && (editingProfileId === profile.id ? <><button type="button" disabled={busy} onClick={() => void saveProfile(profile, { name: editingProfileName })} className="rounded-lg bg-[#f9be4b] p-2 text-[#171821]"><Check size={13} /></button><button type="button" onClick={() => setEditingProfileId('')} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-[#a2a2ae]">Cancel</button></> : <><button type="button" onClick={() => { setEditingProfileId(profile.id); setEditingProfileName(profile.name); }} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-[#a2a2ae]">Rename</button><button type="button" disabled={busy} onClick={() => void saveProfile(profile, { isActive: !profile.isActive })} className="rounded-lg border border-white/10 px-2 py-1 text-xs text-[#a2a2ae]">{profile.isActive ? 'Archive' : 'Restore'}</button></>)}</div>)}{!current.profiles.length && <p className="rounded-xl border border-dashed border-white/10 p-4 text-sm text-[#898997]">No profiles yet.</p>}</div></section>

      <section className="rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5"><div className="flex items-center gap-2"><Shield size={17} className="text-[#f9be4b]" /><h2 className="text-xl font-semibold">Members</h2></div><div className="mt-4 space-y-2">{current.members.map((member) => <div key={member.id} className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#12131a] p-3"><span className="min-w-0 flex-1 truncate text-sm font-semibold">{member.username}</span><span className="text-[10px] uppercase text-[#777984]">{member.role} · {member.status}</span>{isHost && member.status === 'pending' && <><button type="button" disabled={busy} onClick={() => void respondToRequest(member.id, 'accept')} className="rounded-lg bg-[#f9be4b] px-2 py-1.5 text-xs font-bold text-[#171821]">Accept</button><button type="button" disabled={busy} onClick={() => void respondToRequest(member.id, 'deny')} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs text-[#a2a2ae]">Deny</button></>}{isHost && member.role !== 'host' && member.status === 'active' && <button type="button" disabled={busy} onClick={() => void respondToRequest(member.id, 'remove')} className="rounded-lg border border-white/10 p-2 text-[#898997] hover:text-[#ff9b90]" aria-label={`Remove ${member.username}`}><Trash2 size={13} /></button>}</div>)}</div>{isHost && current.night.accessMode === 'private' && <form className="mt-4 flex gap-2" onSubmit={(event) => { event.preventDefault(); void inviteMember(); }}><input value={inviteUsername} onChange={(event) => setInviteUsername(event.target.value)} maxLength={20} placeholder="Account username" className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#f9be4b]/50" /><button type="submit" disabled={busy || !inviteUsername.trim()} className="rounded-lg border border-[#42d1b1]/30 px-3 text-xs font-bold text-[#42d1b1] disabled:opacity-50">Invite</button></form>}{isHost && current.night.accessMode !== 'private' && <p className="mt-4 text-xs text-[#898997]">Share the four-letter code. {current.night.accessMode === 'invitational' ? 'Requests appear here for your approval.' : 'Public access is immediate.'}</p>}</section>
    </div>

    {isHost && <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5" data-testid="panel-game-night-library"><div className="flex items-center gap-2"><Gamepad2 size={17} className="text-[#42d1b1]" /><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">Host panel</p><h2 className="mt-1 text-2xl font-semibold tracking-[-0.05em]">Choose this Game Night’s games</h2></div></div><p className="mt-2 text-sm leading-6 text-[#898997]">Your group starts with an empty article shelf. Add only the guides you want members to see, then organize their variations and child variations.</p><label className="mt-4 block text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Article or local game<select value={curatedGameSlug} onChange={(event) => setCuratedGameSlug(event.target.value)} className="admin-input mt-2">{allGameOptions.map((game) => <option key={game.slug} value={game.slug}>{game.title}</option>)}</select></label>{curatedGame && <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#12131a] p-4"><p className="text-sm font-semibold">{curatedGame.title}</p><p className="mt-1 text-xs text-[#898997]">Top-level variations can contain child variations, such as “Local → Normal”.</p><div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto]"><input value={newVariationRoot} onChange={(event) => setNewVariationRoot(event.target.value)} maxLength={120} placeholder="Add a main variation" className="admin-input" /><button type="button" onClick={addVariationRoot} disabled={!newVariationRoot.trim()} className="rounded-lg border border-white/10 px-3 text-xs font-semibold text-[#a2a2ae] disabled:opacity-40">Add main</button></div>{variationTree.length > 0 && <><label className="mt-4 block text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Add a child under<select value={variationParentIndex} onChange={(event) => setVariationParentIndex(Number(event.target.value))} className="admin-input mt-2">{variationTree.map((node, index) => <option key={`${node.name}-${index}`} value={index}>{node.name}</option>)}</select></label><div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]"><input value={newVariationChild} onChange={(event) => setNewVariationChild(event.target.value)} maxLength={120} placeholder="Child variation" className="admin-input" /><button type="button" onClick={addVariationChild} disabled={!newVariationChild.trim()} className="rounded-lg border border-[#42d1b1]/30 px-3 text-xs font-semibold text-[#42d1b1] disabled:opacity-40">Add child</button></div></>}<div className="mt-4 space-y-2">{variationTree.map((node, rootIndex) => <div key={`${node.name}-${rootIndex}`} className="rounded-lg border border-white/[0.07] bg-[#171821] p-3"><div className="flex items-center gap-2"><span className="min-w-0 flex-1 text-sm font-semibold">{node.name}</span><button type="button" onClick={() => setVariationTree((items) => items.filter((_, index) => index !== rootIndex))} className="text-xs text-[#898997] hover:text-[#ff9b90]">Remove</button></div>{node.children.map((child, childIndex) => <div key={`${child.name}-${childIndex}`} className="ml-4 mt-2 flex items-center gap-2 border-l border-[#42d1b1]/30 pl-3 text-xs text-[#a2a2ae]"><span className="min-w-0 flex-1">{child.name}</span><button type="button" onClick={() => setVariationTree((items) => items.map((item, index) => index === rootIndex ? { ...item, children: item.children.filter((_, childPosition) => childPosition !== childIndex) } : item))} className="text-[#777984] hover:text-[#ff9b90]">Remove</button></div>)}</div>)}</div><button type="button" disabled={busy || !curatedGame} onClick={() => void saveCuratedGame()} className="mt-4 rounded-xl bg-[#f9be4b] px-4 py-2.5 text-xs font-bold text-[#171821] disabled:opacity-50">Save game and variations</button></div>}<div className="mt-5 border-t border-white/[0.08] pt-4"><p className="text-xs font-bold uppercase tracking-[0.14em] text-[#777984]">Games in this group</p>{current.selectedGames.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2">{current.selectedGames.map((game) => <div key={game.gameSlug} className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-[#12131a] p-3"><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{game.title}</p><p className="mt-1 text-xs text-[#898997]">{game.variationTree.length ? game.variationTree.map((node) => node.children.length ? `${node.name} (${node.children.map((child) => child.name).join(', ')})` : node.name).join(' · ') : 'Standard rules'}</p></div><button type="button" disabled={busy} onClick={() => void removeCuratedGame(game.gameSlug)} className="rounded-lg p-2 text-[#898997] hover:text-[#ff9b90]" aria-label={`Remove ${game.title} from Game Night`}><Trash2 size={14} /></button></div>)}</div> : <p className="mt-3 rounded-xl border border-dashed border-white/10 px-4 py-5 text-sm text-[#898997]">No articles have been added. Members will see an empty game shelf until you add one.</p>}</div></section>}

    <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5"><div className="flex items-center gap-2"><Sparkles size={17} className="text-[#f9be4b]" /><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#f9be4b]">What should we play?</p><h2 className="mt-1 text-xl font-semibold">Pick from the inventory</h2></div></div><p className="mt-2 text-xs leading-5 text-[#898997]">The picker checks player count and only includes catalog games in the Inventory Bank plus your local games.</p><div className="mt-4 flex flex-wrap gap-2">{activeProfiles.map((profile) => <label key={profile.id} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-xs ${playingProfileIds.includes(profile.id) ? 'border-[#42d1b1]/40 bg-[#42d1b1]/[0.08] text-[#42d1b1]' : 'border-white/10 text-[#a2a2ae]'}`}><input type="checkbox" checked={playingProfileIds.includes(profile.id)} onChange={(event) => setPlayingProfileIds((ids) => event.target.checked ? [...ids, profile.id] : ids.filter((id) => id !== profile.id))} className="accent-[#42d1b1]" />{profile.name}</label>)}</div>{!activeProfiles.length && <p className="mt-3 text-xs text-[#898997]">Add active family profiles to filter by who is playing.</p>}<div className="mt-4 flex flex-wrap items-center gap-3"><button type="button" disabled={!eligibleGames.length} onClick={pickGame} className="inline-flex items-center gap-2 rounded-xl bg-[#f9be4b] px-4 py-3 text-sm font-bold text-[#171821] disabled:opacity-45"><Sparkles size={15} /> Pick a game</button><span className="text-xs text-[#898997]">{eligibleGames.length} games fit {playingProfileIds.length} selected profile{playingProfileIds.length === 1 ? '' : 's'}.</span>{pickedGame && <p className="w-full rounded-xl border border-[#f9be4b]/20 bg-[#302718]/30 p-3 text-sm text-[#f9be4b]">Try <strong>{pickedGame}</strong> tonight.</p>}</div></section>

    {isHost && <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">Only for this group</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Local games</h2><p className="mt-2 text-sm text-[#898997]">These games are visible only to members of this Game Night.</p><div className="mt-4 grid gap-2 sm:grid-cols-2"><input value={localTitle} onChange={(event) => setLocalTitle(event.target.value)} placeholder="Game title" className="admin-input" /><input value={localDescription} onChange={(event) => setLocalDescription(event.target.value)} placeholder="Short description" className="admin-input" /><input type="number" min={1} max={100} value={localMinPlayers} onChange={(event) => setLocalMinPlayers(Number(event.target.value))} aria-label="Minimum players" className="admin-input" /><input type="number" min={1} max={100} value={localMaxPlayers} onChange={(event) => setLocalMaxPlayers(Number(event.target.value))} aria-label="Maximum players" className="admin-input" /><input value={localModeName} onChange={(event) => setLocalModeName(event.target.value)} placeholder="Scorekeeper mode name" className="admin-input" /><select value={localModeStrategy} onChange={(event) => setLocalModeStrategy(event.target.value as typeof localModeStrategy)} className="admin-input"><option value="points">Points</option><option value="winner">Who won?</option><option value="first_to">First to target</option></select>{localModeStrategy === 'points' && <select value={localModeDirection} onChange={(event) => setLocalModeDirection(event.target.value as typeof localModeDirection)} className="admin-input"><option value="highest">Highest wins</option><option value="lowest">Lowest wins</option></select>}{localModeStrategy === 'first_to' && <input type="number" min={1} max={1000000} value={localTargetScore} onChange={(event) => setLocalTargetScore(Number(event.target.value))} aria-label="Target score" className="admin-input" />}<input value={localVariations} onChange={(event) => setLocalVariations(event.target.value)} placeholder="Variations, separated by commas" className="admin-input sm:col-span-2" /><textarea value={localRules} onChange={(event) => setLocalRules(event.target.value)} placeholder="Rules, one step per line" className="admin-input min-h-24 resize-y sm:col-span-2" /></div><button type="button" disabled={busy || !localTitle.trim()} onClick={() => void addLocalGame()} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#f9be4b] px-4 py-3 text-sm font-bold text-[#171821] disabled:opacity-50"><Plus size={15} /> Add local game</button><div className="mt-4 grid gap-2 sm:grid-cols-2">{localGames.map((game) => <div key={game.id} className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#12131a] p-3"><Gamepad2 className="shrink-0 text-[#42d1b1]" size={17} /><button type="button" onClick={() => onOpenGame(game.slug)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold">{game.title}</span><span className="text-xs text-[#898997]">{game.minPlayers}–{game.maxPlayers} players</span></button><button type="button" onClick={() => removeLocalGame(game)} className="rounded-lg p-2 text-[#898997] hover:text-[#ff9b90]" aria-label={`Remove ${game.title}`}><Trash2 size={14} /></button></div>)}</div></section>}

    {isHost && <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5"><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#42d1b1]">House rules</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Set rules and article version</h2><p className="mt-2 text-sm text-[#898997]">A badge appears on the game guide when this group has a house rule or variation.</p><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Game<select value={ruleGameSlug} onChange={(event) => setRuleGameSlug(event.target.value)} className="admin-input mt-2">{houseRuleGames.map((game) => <option key={game.slug} value={game.slug}>{game.title}</option>)}</select></label><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Rules version<input value={rulesVersion} onChange={(event) => setRulesVersion(event.target.value)} maxLength={24} placeholder="1.0" className="admin-input mt-2" /></label><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997] sm:col-span-2">House variation<input value={houseVariation} onChange={(event) => setHouseVariation(event.target.value)} maxLength={120} placeholder="Local, normal, beginner…" className="admin-input mt-2" /></label><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997] sm:col-span-2">House rules<textarea value={houseRulesText} onChange={(event) => setHouseRulesText(event.target.value)} maxLength={6000} placeholder="Add rules for this group…" className="admin-input mt-2 min-h-24 resize-y" /></label></div><button type="button" disabled={busy || !ruleGameSlug} onClick={() => void saveHouseRules()} className="mt-3 rounded-xl border border-[#42d1b1]/30 px-4 py-3 text-sm font-bold text-[#42d1b1] disabled:opacity-50">Save house rules</button></section>}

    <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821]/70 p-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#e9a4cc]">The family ledger</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Game timeline</h2><p className="mt-1 text-xs text-[#898997]">Live sessions and manually added past games.</p></div><button type="button" onClick={openPastGameForm} className="inline-flex items-center gap-2 rounded-xl bg-[#f9be4b] px-3 py-2.5 text-xs font-bold text-[#171821]"><Plus size={14} /> Add previous game</button></div>
      {showPastGameForm && <div className="mt-5 rounded-2xl border border-white/[0.08] bg-[#12131a] p-4"><div className="grid gap-3 sm:grid-cols-2"><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Game<select value={pastGameSlug} onChange={(event) => { setPastGameSlug(event.target.value); setPastVariation(''); }} className="admin-input mt-2">{allGameOptions.map((game) => <option key={game.slug} value={game.slug}>{game.title}</option>)}</select></label><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Scorekeeper mode<select value={pastModeId} onChange={(event) => setPastModeId(event.target.value)} className="admin-input mt-2">{pastGame?.scorekeeperModes?.map((mode) => <option key={mode.id} value={mode.id}>{mode.name}</option>)}</select></label><label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Date played<input type="date" value={pastDate} onChange={(event) => setPastDate(event.target.value)} className="admin-input mt-2" /></label>{pastGame?.variations?.length ? <label className="text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Variation<select value={pastVariation} onChange={(event) => setPastVariation(event.target.value)} className="admin-input mt-2"><option value="">Standard rules</option>{pastGame.variations.map((variation) => <option key={variation}>{variation}</option>)}</select></label> : null}</div><div className="mt-4 space-y-2">{pastPlayers.map((player, index) => <div key={index} className="grid gap-2 rounded-xl border border-white/[0.07] bg-[#171821] p-3 sm:grid-cols-[1.2fr_1fr_.7fr_auto]"><label className="text-[9px] font-bold uppercase text-[#777984]">Family profile<select value={player.profileId} onChange={(event) => { const profile = activeProfiles.find((item) => item.id === event.target.value); setPastPlayers((items) => items.map((item, i) => i === index ? { ...item, profileId: event.target.value, name: profile?.name || '' } : item)); }} className="admin-input mt-1.5"><option value="">Guest / custom name</option>{activeProfiles.map((profile) => <option key={profile.id} value={profile.id}>{profile.name}</option>)}</select></label><label className="text-[9px] font-bold uppercase text-[#777984]">Player name<input disabled={Boolean(player.profileId)} value={player.name} onChange={(event) => setPastPlayers((items) => items.map((item, i) => i === index ? { ...item, name: event.target.value } : item))} className="admin-input mt-1.5" /></label>{pastMode?.strategy !== 'winner' && <label className="text-[9px] font-bold uppercase text-[#777984]">Score<input type="number" value={player.score} onChange={(event) => setPastPlayers((items) => items.map((item, i) => i === index ? { ...item, score: event.target.value } : item))} className="admin-input mt-1.5" /></label>}<div className="flex items-end gap-2">{pastMode?.strategy !== 'points' && <label className="mb-2 flex items-center gap-1.5 text-xs text-[#f9be4b]"><input type="radio" checked={player.winner} onChange={() => setPastPlayers((items) => items.map((item, i) => ({ ...item, winner: i === index })))} /> Winner</label>}{pastPlayers.length > 2 && <button type="button" onClick={() => setPastPlayers((items) => items.filter((_, i) => i !== index))} className="mb-1 rounded-lg p-2 text-[#898997] hover:text-[#ff9b90]" aria-label={`Remove player ${index + 1}`}><Trash2 size={14} /></button>}</div></div>)}<button type="button" disabled={pastPlayers.length >= 8} onClick={() => setPastPlayers((items) => [...items, { name: '', profileId: '', score: '0', winner: false }])} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#42d1b1] disabled:opacity-50"><Plus size={13} /> Add player</button></div><label className="mt-4 block text-[10px] font-bold uppercase tracking-[0.13em] text-[#898997]">Game note<textarea value={pastNote} onChange={(event) => setPastNote(event.target.value)} maxLength={1000} placeholder="A good night, a close finish, or anything to remember…" className="admin-input mt-2 min-h-16 resize-y" /></label><div className="mt-4 flex gap-2"><button type="button" disabled={busy} onClick={() => void savePastGame()} className="rounded-xl bg-[#f9be4b] px-4 py-2.5 text-xs font-bold text-[#171821] disabled:opacity-50">Save game</button><button type="button" onClick={() => setShowPastGameForm(false)} className="rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-[#a2a2ae]">Cancel</button></div></div>}
      {current.timeline.length ? <ol className="mt-5 space-y-2">{current.timeline.map((session) => <li key={session.id} className="rounded-xl border border-white/[0.08] bg-[#12131a] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2"><Gamepad2 size={15} className="text-[#42d1b1]" /><p className="truncate text-sm font-semibold">{session.gameTitle || session.gameSlug}</p></div><p className="mt-1 text-xs text-[#777984]">{new Date(session.playedAt || session.startedAt).toLocaleDateString()} · {session.modeName}{session.variation ? ` · ${session.variation}` : ''}</p></div><span className="rounded-full border border-white/10 px-2 py-1 text-[9px] font-bold uppercase tracking-[0.1em] text-[#898997]">{session.source === 'historical' ? 'Past game' : 'Live game'}</span></div><div className="mt-3 flex flex-wrap gap-2">{session.players.map((player, index) => <span key={`${player.name}-${index}`} className={`rounded-lg px-2.5 py-1.5 text-xs ${player.isWinner ? 'bg-[#f9be4b]/10 text-[#f9be4b]' : 'bg-white/[0.05] text-[#c2c0c0]'}`}>{player.name}{session.strategy !== 'winner' ? ` · ${player.score}` : ''}{player.isWinner ? ' · Winner' : ''}</span>)}</div>{session.note && <p className="mt-3 border-t border-white/[0.07] pt-3 text-xs leading-5 text-[#a2a2ae]">“{session.note}”</p>}</li>)}</ol> : <div className="mt-5 rounded-xl border border-dashed border-white/15 px-5 py-8 text-center text-sm text-[#898997]">No games in the timeline yet.</div>}
    </section>
  </section>;
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33
}
