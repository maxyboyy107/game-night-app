import { useMemo, useState } from "react";
import {
  Archive,
  EyeOff,
  Check,
  ChevronDown,
  CircleHelp,
  Copy,
  Gamepad2,
  LogOut,
  Plus,
  QrCode,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { Link } from "wouter";
import { QRCodeSVG } from "qrcode.react";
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
  const [joinCode, setJoinCode] = useState(
    () =>
      new URLSearchParams(window.location.search)
        .get("join")
        ?.toUpperCase()
        .replace(/[^A-Z]/g, "")
        .slice(0, 4) || "",
  );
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
  const [confirmation, setConfirmation] = useState<{
    action: "delete" | "hide" | "leave";
    step: 1 | 2;
  } | null>(null);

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
    } finally {
      setBusy(false);
    }
  };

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
  const inviteUrl = selectedNight
    ? `${window.location.origin}${import.meta.env.BASE_URL}game-nights?join=${encodeURIComponent(selectedNight.joinCode)}`
    : "";
  const confirmGameNightAction = () => {
    if (!selectedNight || !confirmation || confirmation.step !== 2) return;
    const action = confirmation.action;
    const actionMap = {
      delete: () => night.deleteGameNight(selectedNight.id),
      hide: () => night.hideGameNight(selectedNight.id),
      leave: () => night.leaveGameNight(selectedNight.id),
    };
    setConfirmation(null);
    void runAction(actionMap[action], {
      delete: "Game Night deleted.",
      hide: "Game Night hidden from your list. Rejoin it with the invite code.",
      leave: "You left the Game Night. Rejoin it with the invite code.",
    }[action]);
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
                <div className="flex items-center gap-4 self-start sm:self-auto">
                  <div className="rounded-xl bg-white p-2" data-testid="qr-game-night-invite">
                    <QRCodeSVG value={inviteUrl} size={104} level="M" />
                  </div>
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#898997]">
                      <QrCode size={13} className="text-[#f9be4b]" /> Scan to
                      join
                    </p>
                    <button
                      type="button"
                      onClick={() => void copyJoinCode()}
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#171821]/70 px-4 py-3 font-mono text-sm font-bold tracking-[0.18em] hover:border-[#f9be4b]/40"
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
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {selectedNight.role === "host" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      setConfirmation({ action: "delete", step: 1 })
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-[#ff9b90]/25 px-3 py-2 text-xs font-semibold text-[#ff9b90] hover:bg-[#ff9b90]/[0.07] disabled:opacity-50"
                    data-testid="button-delete-game-night"
                  >
                    <Trash2 size={14} /> Delete Game Night
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmation({ action: "hide", step: 1 })
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-[#c2c0c0] hover:border-[#f9be4b]/40 disabled:opacity-50"
                      data-testid="button-hide-game-night"
                    >
                      <EyeOff size={14} /> Hide from my list
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmation({ action: "leave", step: 1 })
                      }
                      className="inline-flex items-center gap-2 rounded-xl border border-[#ff9b90]/25 px-3 py-2 text-xs font-semibold text-[#ff9b90] hover:bg-[#ff9b90]/[0.07] disabled:opacity-50"
                      data-testid="button-leave-game-night"
                    >
                      <LogOut size={14} /> Leave Game Night
                    </button>
                  </>
                )}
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
      {confirmation && selectedNight ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#090a0e]/80 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="game-night-confirm-title"
          data-testid="dialog-game-night-confirm"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#ff9b90]/25 bg-[#171821] p-6 shadow-2xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#ff9b90]">
              {confirmation.step === 1 ? "First warning" : "Final warning"}
            </p>
            <h2
              id="game-night-confirm-title"
              className="mt-2 text-2xl font-semibold"
            >
              {confirmation.action === "delete"
                ? "Delete this Game Night?"
                : confirmation.action === "leave"
                  ? "Leave this Game Night?"
                  : "Hide this Game Night?"}
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#c2c0c0]">
              {confirmation.action === "delete"
                ? "This permanently deletes the Game Night, its profiles, games, rules, inventory, and saved results for every member."
                : confirmation.action === "leave"
                  ? "You will lose access to this Game Night and its shared profiles until you rejoin with the code. Shared data will remain for everyone else."
                  : "This removes the Game Night from your list but keeps your membership and all shared data. You can show it again by rejoining with its code."}
            </p>
            {confirmation.step === 2 ? (
              <p className="mt-3 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.06] p-3 text-xs leading-5 text-[#ffb5ac]">
                {confirmation.action === "delete"
                  ? `Final check: "${selectedNight.name}" cannot be restored after deletion.`
                  : confirmation.action === "leave"
                    ? `Final check: you are leaving "${selectedNight.name}".`
                    : `Final check: "${selectedNight.name}" will disappear from your joined list.`}
              </p>
            ) : null}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmation(null)}
                className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-[#c2c0c0]"
                data-testid="button-cancel-game-night-action"
              >
                Cancel
              </button>
              {confirmation.step === 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmation((current) =>
                      current ? { ...current, step: 2 } : current,
                    )
                  }
                  className="rounded-xl bg-[#ff9b90] px-4 py-2.5 text-sm font-bold text-[#171821]"
                  data-testid="button-continue-game-night-warning"
                >
                  Continue to final warning
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={confirmGameNightAction}
                  className="rounded-xl bg-[#ff9b90] px-4 py-2.5 text-sm font-bold text-[#171821] disabled:opacity-50"
                  data-testid="button-confirm-game-night-action"
                >
                  {confirmation.action === "delete"
                    ? "Delete permanently"
                    : confirmation.action === "leave"
                      ? "Leave Game Night"
                      : "Hide from my list"}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
