import { useEffect, useState } from 'react';
import { ChevronDown, Plus, Users, X } from 'lucide-react';
import { Link } from 'wouter';

export type GameNightOption = {
  id: string;
  name: string;
  joinCode: string;
  role: 'host' | 'member';
  isActive: boolean;
};

type Props = {
  userId?: string;
  onActiveChange: (night?: GameNightOption) => void;
};

async function requestGameNights(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = response.status === 204 ? undefined : await response.json();
  if (!response.ok) throw new Error(payload?.error || 'The Game Night request failed.');
  return payload;
}

export function GameNightSwitcher({ userId, onActiveChange }: Props) {
  const [nights, setNights] = useState<GameNightOption[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const result = await requestGameNights('/game-nights') as { gameNights: GameNightOption[] };
    setNights(result.gameNights);
    onActiveChange(result.gameNights.find((night) => night.isActive));
  };

  useEffect(() => {
    setNights([]);
    onActiveChange(undefined);
    if (!userId) return;
    let active = true;
    void requestGameNights('/game-nights').then((result: { gameNights: GameNightOption[] }) => {
      if (!active) return;
      setNights(result.gameNights);
      onActiveChange(result.gameNights.find((night) => night.isActive));
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Game Nights could not be loaded.');
    });
    return () => { active = false; };
  }, [userId]);

  const mutate = async (path: string, method: string, body: unknown) => {
    setBusy(true);
    setError('');
    try {
      await requestGameNights(path, method, body);
      await load();
      setDialogOpen(false);
      setName('');
      setJoinCode('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The Game Night could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  if (!userId) return null;
  const active = nights.find((night) => night.isActive);
  return <>
    <div className="flex items-center gap-2">
      {active && <Link href="/game-night" className="hidden rounded-lg border border-[#f9be4b]/20 px-2.5 py-2 text-[10px] font-bold uppercase tracking-[0.12em] text-[#f9be4b] hover:bg-[#f9be4b]/10 sm:block" data-testid="link-game-night-dashboard">GN</Link>}
      {nights.length > 1 ? <label className="relative hidden sm:block">
        <span className="sr-only">Active Game Night</span>
        <select value={active?.id || ''} onChange={(event) => {
          void mutate(`/game-nights/${event.target.value}/active`, 'PUT', {});
        }} className="h-9 max-w-36 appearance-none rounded-lg border border-white/10 bg-[#12131a] py-1 pl-3 pr-8 text-xs font-semibold text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50" data-testid="select-active-game-night">
          {nights.map((night) => <option key={night.id} value={night.id}>{night.name}</option>)}
        </select><ChevronDown size={13} className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[#898997]" />
      </label> : <button type="button" onClick={() => setDialogOpen(true)} className="hidden max-w-36 truncate rounded-lg border border-white/10 px-2.5 py-2 text-xs font-semibold text-[#c2c0c0] hover:border-[#f9be4b]/50 sm:block" data-testid="button-active-game-night">{active?.name || 'Choose a Game Night'}</button>}
      <button type="button" onClick={() => { setError(''); setDialogOpen(true); }} className="grid h-9 w-9 place-items-center rounded-lg border border-[#f9be4b]/25 text-[#f9be4b] hover:bg-[#f9be4b]/10" aria-label="Create or join a Game Night" data-testid="button-manage-game-nights"><Users size={15} /></button>
    </div>
    {dialogOpen && <div className="fixed inset-0 z-50 grid place-items-center bg-[#090a0e]/80 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Choose a Game Night" data-testid="dialog-game-nights">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#171821] p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f9be4b]">Your shared table</p><h2 className="mt-2 text-2xl font-semibold">Game Nights</h2><p className="mt-1 text-sm text-[#898997]">Create one or join with a four-letter code.</p></div><button onClick={() => setDialogOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg text-[#898997] hover:bg-white/5" aria-label="Close Game Nights"><X size={17} /></button></div>
        {nights.length > 0 && <div className="mt-5 space-y-2">{nights.map((night) => <div key={night.id} className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-[#12131a] p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{night.name}</p><p className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#898997]">{night.role} · {night.joinCode}</p></div><button type="button" disabled={night.isActive || busy} onClick={() => void mutate(`/game-nights/${night.id}/active`, 'PUT', {})} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-[#f9be4b] disabled:opacity-40">{night.isActive ? 'Active' : 'Switch'}</button></div>)}</div>}
        <form className="mt-5 rounded-xl border border-white/[0.08] p-4" onSubmit={(event) => { event.preventDefault(); void mutate('/game-nights', 'POST', { name }); }}>
          <label className="block text-[10px] font-bold uppercase tracking-[0.14em] text-[#898997]">Create a Game Night<input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Family Game Night" className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#12131a] px-3 text-sm normal-case tracking-normal text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50" data-testid="input-create-game-night" /></label>
          <button type="submit" disabled={busy || !name.trim()} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#f9be4b] py-2.5 text-xs font-bold text-[#171821] disabled:opacity-50" data-testid="button-create-game-night"><Plus size={14} /> Create and become Host</button>
        </form>
        <form className="mt-3 flex gap-2" onSubmit={(event) => { event.preventDefault(); void mutate('/game-nights/join', 'POST', { joinCode }); }}>
          <input value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4))} maxLength={4} placeholder="ABCD" className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12131a] px-3 font-mono text-sm uppercase tracking-[0.2em] text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50" aria-label="Four-letter join code" data-testid="input-game-night-code" />
          <button type="submit" disabled={busy || joinCode.length !== 4} className="rounded-lg border border-[#f9be4b]/30 px-4 text-xs font-bold text-[#f9be4b] disabled:opacity-50" data-testid="button-join-game-night">Join</button>
        </form>
        {error && <p className="mt-3 text-xs text-[#ff9b90]" role="alert" data-testid="status-game-night-error">{error}</p>}
      </div>
    </div>}
  </>;
}
