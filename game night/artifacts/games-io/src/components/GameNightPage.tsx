import { useEffect, useMemo, useState } from 'react';
import { Archive, CalendarDays, Dice5, Gamepad2, Plus, Trash2, Users } from 'lucide-react';
import type { Game } from '../data/games';
import type { GameNightOption } from './GameNightSwitcher';

type FamilyProfile = { id: string; name: string; color: string | null; avatar: string | null; isActive: boolean };
type LocalMode = { id: string; name: string; strategy: 'points' | 'winner' | 'target' | 'rounds'; direction?: 'highest' | 'lowest'; targetScore?: number };
type LocalGame = { id: string; title: string; description: string; players: string; duration: string; rules: string[]; scorekeeperModes: LocalMode[] };
type GameNightData = { familyProfiles: FamilyProfile[]; localGames: LocalGame[] };
type GameLog = { id: string; gameTitle: string; gameSlug: string; playedAt: string; winnerName: string | null; note: string | null; gameNightEventId: string | null };
type InventoryEntry = { gameSlug: string; catalogItemId: string; quantity: number; item: { name: string } };
type PickerItem = { kind: 'guide' | 'local' | 'inventory'; title: string; gameSlug?: string; details: string };

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw new Error(payload?.error || 'Game Night request failed.');
  return payload as T;
}

const scorekeeperModes: LocalMode[] = [
  { id: 'points-high', name: 'Points (Highest Wins)', strategy: 'points', direction: 'highest' },
  { id: 'points-low', name: 'Points (Lowest Wins)', strategy: 'points', direction: 'lowest' },
  { id: 'target-200', name: 'First to 200', strategy: 'target', targetScore: 200 },
  { id: 'winner', name: 'Who Won?', strategy: 'winner' },
  { id: 'rounds', name: 'Round-Based Tally', strategy: 'rounds', direction: 'highest' },
];

export function GameNightPage({ gameNight, games, onOpenGame }: { gameNight?: GameNightOption; games: Game[]; onOpenGame: (slug: string) => void }) {
  const [data, setData] = useState<GameNightData>();
  const [logs, setLogs] = useState<GameLog[]>([]);
  const [inventory, setInventory] = useState<InventoryEntry[]>([]);
  const [profileName, setProfileName] = useState('');
  const [profileColor, setProfileColor] = useState('#f9be4b');
  const [localTitle, setLocalTitle] = useState('');
  const [localDescription, setLocalDescription] = useState('');
  const [localDuration, setLocalDuration] = useState('');
  const [variationName, setVariationName] = useState('');
  const [variationGame, setVariationGame] = useState('');
  const [minimumPlayers, setMinimumPlayers] = useState('');
  const [maximumMinutes, setMaximumMinutes] = useState('');
  const [pick, setPick] = useState<PickerItem>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!gameNight) return;
    const [night, history, owned] = await Promise.all([
      request<GameNightData>(`/game-nights/${gameNight.id}`),
      request<{ gameLogs: GameLog[] }>(`/game-nights/${gameNight.id}/history`),
      request<{ items: InventoryEntry[] }>(`/game-nights/${gameNight.id}/inventory`),
    ]);
    setData(night);
    setLogs(history.gameLogs);
    setInventory(owned.items);
  };

  useEffect(() => {
    setData(undefined);
    setLogs([]);
    if (!gameNight) return;
    let active = true;
    void Promise.all([
      request<GameNightData>(`/game-nights/${gameNight.id}`),
      request<{ gameLogs: GameLog[] }>(`/game-nights/${gameNight.id}/history`),
      request<{ items: InventoryEntry[] }>(`/game-nights/${gameNight.id}/inventory`),
    ]).then(([night, history, owned]) => {
      if (!active) return;
      setData(night);
      setLogs(history.gameLogs);
      setInventory(owned.items);
      setError('');
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Game Night data could not be loaded.');
    });
    return () => { active = false; };
  }, [gameNight?.id]);

  const mutate = async (action: () => Promise<unknown>, success?: () => void) => {
    setBusy(true);
    setError('');
    try {
      await action();
      success?.();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The change could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const pickerItems = useMemo((): PickerItem[] => {
    if (!data) return [];
    const minimum = Number(minimumPlayers);
    const maxTime = Number(maximumMinutes);
    const fits = (players: string, duration: string) => {
      const playerCount = players.match(/\d+/g)?.map(Number) || [];
      const times = duration.match(/\d+/g)?.map(Number) || [];
      return (!minimumPlayers || playerCount.length === 0 || Math.min(...playerCount) <= minimum)
        && (!minimumPlayers || playerCount.length === 0 || Math.max(...playerCount) >= minimum)
        && (!maximumMinutes || times.length === 0 || Math.min(...times) <= maxTime);
    };
    const guideItems = games.filter((game) => fits(game.players, game.duration)).map((game) => ({
      kind: 'guide' as const, title: game.title, gameSlug: game.slug, details: `${game.players} · ${game.duration}`,
    }));
    const localItems = data.localGames.filter((game) => fits(game.players, game.duration)).map((game) => ({
      kind: 'local' as const, title: game.title, details: game.players || 'Local Game',
    }));
    const ownedItems = inventory.map((entry) => ({
      kind: 'inventory' as const,
      title: entry.item.name,
      gameSlug: entry.gameSlug,
      details: `${games.find((game) => game.slug === entry.gameSlug)?.title || entry.gameSlug} · ${entry.quantity} owned`,
    }));
    return [...guideItems, ...localItems, ...ownedItems];
  }, [data, games, inventory, minimumPlayers, maximumMinutes]);

  if (!gameNight) return <section className="mx-auto max-w-3xl px-5 py-20 text-center"><Users className="mx-auto text-[#f9be4b]" size={28} /><h1 className="mt-4 text-3xl font-semibold">Choose a Game Night</h1><p className="mt-2 text-sm text-[#898997]">Create or join one from the top bar to see its shared profiles and history.</p></section>;
  const isHost = gameNight.role === 'host';
  return <section className="page-enter mx-auto max-w-[1180px] px-5 pb-20 pt-12 sm:px-8" data-testid="page-game-night">
    <div className="flex flex-col justify-between gap-5 rounded-3xl border border-[#f9be4b]/20 bg-[#302718]/40 p-6 sm:flex-row sm:items-end sm:p-8">
      <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f9be4b]">{isHost ? 'Game Night Host' : 'Game Night member'}</p><h1 className="mt-2 text-4xl font-semibold tracking-[-0.07em]">{gameNight.name}</h1><p className="mt-2 text-sm text-[#c2c0c0]">Invite code <span className="ml-1 rounded-md border border-[#f9be4b]/30 px-2 py-1 font-mono font-bold tracking-[0.16em] text-[#f9be4b]">{gameNight.joinCode}</span></p></div>
      <div className="max-w-sm text-sm leading-6 text-[#a2a2ae]">The shared table for your people, game notes, and keepsakes.</div>
    </div>
    {error && <p className="mt-4 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.06] px-4 py-3 text-sm text-[#ff9b90]" role="alert" data-testid="status-game-night-page-error">{error}</p>}
    <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1fr]">
      <section className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#42d1b1]">Your people</p><h2 className="mt-2 text-2xl font-semibold">Family Profiles</h2>
        {isHost && <form className="mt-4 flex flex-wrap gap-2" onSubmit={(event) => {
          event.preventDefault();
          void mutate(() => request(`/game-nights/${gameNight.id}/family-profiles`, 'POST', { name: profileName, color: profileColor }), () => setProfileName(''));
        }}><input value={profileName} onChange={(event) => setProfileName(event.target.value)} maxLength={32} placeholder="Profile name" className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm outline-none focus:border-[#f9be4b]/50" data-testid="input-gn-family-profile" /><input value={profileColor} onChange={(event) => setProfileColor(event.target.value)} type="color" aria-label="Profile color" className="h-10 w-12 rounded-lg border border-white/10 bg-[#12131a] p-1" /><button type="submit" disabled={busy || !profileName.trim()} className="inline-flex items-center gap-1 rounded-lg bg-[#f9be4b] px-3 text-xs font-bold text-[#171821] disabled:opacity-50" data-testid="button-add-gn-profile"><Plus size={14} /> Add</button></form>}
        <div className="mt-4 space-y-2">{data?.familyProfiles.map((profile) => <div key={profile.id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-[#12131a] p-3"><span className="grid h-9 w-9 place-items-center rounded-xl text-sm font-bold text-[#171821]" style={{ backgroundColor: profile.color || '#f9be4b' }}>{profile.avatar || profile.name.slice(0, 1).toUpperCase()}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{profile.name}</p><p className="text-[10px] uppercase tracking-[0.12em] text-[#777984]">{profile.isActive ? 'Permanent Family Profile' : 'Archived · stats kept'}</p></div>{isHost && <button type="button" disabled={busy} onClick={() => void mutate(() => request(`/game-nights/${gameNight.id}/family-profiles/${profile.id}`, 'PATCH', { isActive: !profile.isActive }))} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#a2a2ae] hover:text-[#f9be4b]" aria-label={profile.isActive ? `Archive ${profile.name}` : `Restore ${profile.name}`}><Archive size={14} /></button>}</div>)}</div>
        {!data?.familyProfiles.length && <p className="mt-4 rounded-xl border border-dashed border-white/15 p-5 text-center text-sm text-[#898997]">Your permanent player profiles will live here.</p>}
      </section>
      <section className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#f9be4b]">Quick pick</p><h2 className="mt-2 text-2xl font-semibold">What Should We Play?</h2>
        <div className="mt-4 grid grid-cols-2 gap-2"><label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#898997]">Players<input type="number" min="1" max="30" value={minimumPlayers} onChange={(event) => setMinimumPlayers(event.target.value)} placeholder="Any" className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm normal-case tracking-normal text-[#f7f0e4]" data-testid="input-picker-players" /></label><label className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#898997]">Max minutes<input type="number" min="1" value={maximumMinutes} onChange={(event) => setMaximumMinutes(event.target.value)} placeholder="Any" className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm normal-case tracking-normal text-[#f7f0e4]" data-testid="input-picker-time" /></label></div>
        <button type="button" disabled={!pickerItems.length} onClick={() => setPick(pickerItems[Math.floor(Math.random() * pickerItems.length)])} className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#f9be4b] py-3 text-sm font-bold text-[#171821] disabled:opacity-50" data-testid="button-random-game"><Dice5 size={17} /> Pick a game</button>
        {pick && <div className="mt-3 flex items-center gap-3 rounded-xl border border-[#f9be4b]/20 bg-[#302718]/35 p-3" data-testid="card-random-game"><Gamepad2 className="shrink-0 text-[#f9be4b]" size={18} /><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{pick.title}</p><p className="text-[10px] text-[#a2a2ae]">{pick.kind} · {pick.details}</p></div>{pick.gameSlug && pick.kind === 'guide' && <button type="button" onClick={() => onOpenGame(pick.gameSlug!)} className="text-xs font-bold text-[#f9be4b]">Guide</button>}</div>}
        <p className="mt-3 text-[10px] leading-5 text-[#777984]">Includes official guides, your Local Games, and Inventory Bank items marked as owned.</p>
      </section>
    </div>
    <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_1fr]">
      <section className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#42d1b1]">Private to this GN</p><h2 className="mt-2 text-2xl font-semibold">Local Games</h2>
        {isHost && <form className="mt-4 grid gap-2" onSubmit={(event) => {
          event.preventDefault();
          void mutate(() => request(`/game-nights/${gameNight.id}/local-games`, 'POST', {
            title: localTitle,
            description: localDescription,
            duration: localDuration,
            scorekeeperModes,
          }), () => { setLocalTitle(''); setLocalDescription(''); setLocalDuration(''); });
        }}><input value={localTitle} onChange={(event) => setLocalTitle(event.target.value)} maxLength={120} placeholder="Local game name" className="admin-input w-full" data-testid="input-local-game-title" /><input value={localDescription} onChange={(event) => setLocalDescription(event.target.value)} placeholder="Short description" className="admin-input w-full" data-testid="input-local-game-description" /><input value={localDuration} onChange={(event) => setLocalDuration(event.target.value)} placeholder="Play time, e.g. 20 minutes" className="admin-input w-full" data-testid="input-local-game-duration" /><button type="submit" disabled={busy || !localTitle.trim()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#f9be4b] px-3 py-2.5 text-xs font-bold text-[#171821] disabled:opacity-50" data-testid="button-add-local-game"><Plus size={14} /> Add Local Game with all scorekeeper modes</button></form>}
        <div className="mt-4 space-y-2">{data?.localGames.map((game) => <article key={game.id} className="rounded-xl border border-white/[0.07] bg-[#12131a] p-3"><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold">{game.title}</h3><p className="mt-1 text-xs text-[#898997]">{game.description || 'Private Game Night game'}{game.duration ? ` · ${game.duration}` : ''}</p><p className="mt-2 text-[10px] text-[#777984]">{game.scorekeeperModes.map((mode) => mode.name).join(' · ')}</p></div>{isHost && <button type="button" disabled={busy} onClick={() => void mutate(() => request(`/game-nights/${gameNight.id}/local-games/${game.id}`, 'DELETE'))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-[#a2a2ae] hover:text-[#ff9b90]" aria-label={`Delete ${game.title}`}><Trash2 size={14} /></button>}</div></article>)}</div>
        {!data?.localGames.length && <p className="mt-4 rounded-xl border border-dashed border-white/15 p-5 text-center text-sm text-[#898997]">No private games yet.</p>}
        {isHost && <form className="mt-5 flex gap-2" onSubmit={(event) => {
          event.preventDefault();
          const local = data?.localGames.find((game) => game.id === variationGame);
          const gameSlug = local ? undefined : variationGame;
          void mutate(() => request(`/game-nights/${gameNight.id}/variations`, 'POST', { name: variationName, ...(gameSlug ? { gameSlug } : { localGameId: local?.id }) }), () => setVariationName(''));
        }}><select value={variationGame} onChange={(event) => setVariationGame(event.target.value)} className="admin-input min-w-0 flex-1" aria-label="Variation game"><option value="">Choose game for variation</option><optgroup label="Official games">{games.map((game) => <option key={game.slug} value={game.slug}>{game.title}</option>)}</optgroup><optgroup label="Local Games">{data?.localGames.map((game) => <option key={game.id} value={game.id}>{game.title}</option>)}</optgroup></select><input value={variationName} onChange={(event) => setVariationName(event.target.value)} maxLength={80} placeholder="Variation" className="admin-input min-w-0 w-28" /><button type="submit" disabled={busy || !variationName.trim() || !variationGame} className="rounded-lg border border-[#f9be4b]/25 px-3 text-xs font-bold text-[#f9be4b] disabled:opacity-40">Add</button></form>}
      </section>
      <section className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6">
        <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#e9a4cc]">The scrapbook</p><h2 className="mt-2 text-2xl font-semibold">Game Night History</h2>
        <div className="mt-4 space-y-2">{logs.map((log) => <article key={log.id} className="flex items-start gap-3 rounded-xl border border-white/[0.07] bg-[#12131a] p-3" data-testid={`row-gn-history-${log.id}`}><CalendarDays className="mt-0.5 shrink-0 text-[#f9be4b]" size={16} /><div className="min-w-0"><p className="text-sm font-semibold">{log.gameTitle || log.gameSlug}</p><p className="mt-1 text-xs text-[#898997]">{new Date(log.playedAt).toLocaleDateString()} · {log.winnerName ? `${log.winnerName} won` : 'Result recorded'}</p>{log.note && <p className="mt-2 text-xs leading-5 text-[#c2c0c0]">{log.note}</p>}</div></article>)}</div>
        {!logs.length && <p className="mt-4 rounded-xl border border-dashed border-white/15 p-5 text-center text-sm text-[#898997]">Game logs will appear here in date order.</p>}
      </section>
    </div>
    {isHost && data && <section className="mt-8 rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5 sm:p-6">
      <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#f9be4b]">Inventory ownership</p><h2 className="mt-2 text-2xl font-semibold">What does this GN own?</h2><p className="mt-1 text-xs text-[#898997]">Official Inventory Bank items stay managed by Admin; the Host marks which ones this table has.</p>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{games.flatMap((game) => (game as Game & { equipment?: string[] }).equipment?.map((name, index) => {
        const catalogItemId = `${game.slug}-starter-${index}`;
        const owned = inventory.some((item) => item.gameSlug === game.slug && item.catalogItemId === catalogItemId);
        return <button key={`${game.slug}-${catalogItemId}`} type="button" disabled={busy} onClick={() => void mutate(() => request(`/game-nights/${gameNight.id}/inventory/${game.slug}/${catalogItemId}`, 'PUT', { isOwned: !owned, quantity: owned ? 0 : 1 }))} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${owned ? 'border-[#42d1b1]/30 bg-[#42d1b1]/[0.06] text-[#42d1b1]' : 'border-white/10 text-[#a2a2ae]'}`}><span>{game.title} · {name}</span><span>{owned ? 'Owned' : 'Add'}</span></button>;
      })}</div>
    </section>}
  </section>;
}
