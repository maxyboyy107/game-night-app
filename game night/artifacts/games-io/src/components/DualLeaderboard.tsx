import { useEffect, useState } from 'react';
import { Trophy } from 'lucide-react';
import type { Game } from '../data/games';
import type { GameNightOption } from './GameNightSwitcher';

type Entry = { id: string; name: string; gameNightName: string; gamesPlayed: number; wins: number; winStreak: number; bestScore: number | null; badges: string[] };

export function DualLeaderboard({ game, gameNight }: { game: Game; gameNight?: GameNightOption }) {
  const [tab, setTab] = useState<'family' | 'global'>('family');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const modeId = game.scorekeeperModes?.[0]?.id || 'points';

  useEffect(() => {
    let active = true;
    if (tab === 'family' && !gameNight) {
      setEntries([]);
      setError('');
      return;
    }
    const url = tab === 'family'
      ? `/api/game-nights/${gameNight!.id}/games/${encodeURIComponent(game.slug)}/leaderboard?modeId=${encodeURIComponent(modeId)}`
      : `/api/games/${encodeURIComponent(game.slug)}/family-leaderboard?modeId=${encodeURIComponent(modeId)}`;
    setLoading(true);
    setError('');
    void fetch(url, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Leaderboard could not be loaded.');
        return data as { entries: Entry[] };
      })
      .then((data) => { if (active) setEntries(data.entries); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Leaderboard could not be loaded.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, gameNight?.id, game.slug, modeId]);

  return <section className="mt-5 rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5" data-testid="panel-dual-leaderboard">
    <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[0.17em] text-[#f9be4b]">The family scoreboard</p><h2 className="mt-2 text-xl font-semibold">Leaderboard</h2></div><Trophy className="text-[#f9be4b]" size={20} /></div>
    <div className="mt-4 grid grid-cols-2 rounded-lg border border-white/10 p-1" role="tablist" aria-label="Leaderboard scope">
      {(['family', 'global'] as const).map((value) => <button key={value} type="button" onClick={() => setTab(value)} role="tab" aria-selected={tab === value} className={`rounded-md py-2 text-xs font-bold capitalize ${tab === value ? 'bg-[#f9be4b] text-[#171821]' : 'text-[#a2a2ae]'}`} data-testid={`tab-leaderboard-${value}`}>{value}</button>)}
    </div>
    {tab === 'family' && !gameNight ? <p className="mt-4 text-xs leading-5 text-[#898997]">Create or join a Game Night to see your Family leaderboard.</p>
      : loading ? <p className="mt-4 text-xs text-[#898997]" role="status">Loading rankings…</p>
        : error ? <p className="mt-4 text-xs text-[#ff9b90]" role="alert">{error}</p>
          : entries.length ? <ol className="mt-4 space-y-2">{entries.map((entry, index) => <li key={entry.id} className="flex items-center gap-2 rounded-xl bg-[#12131a] p-3" data-testid={`row-dual-leaderboard-${index}`}><span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[#f9be4b]/10 font-mono text-xs font-bold text-[#f9be4b]">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{entry.name}{tab === 'global' ? ` (${entry.gameNightName})` : ''}</p><p className="mt-0.5 truncate text-[10px] text-[#898997]">{entry.gamesPlayed} played · {entry.wins} wins · {entry.winStreak} streak{entry.badges.length ? ` · ${entry.badges.join(', ')}` : ''}</p></div><span className="font-mono text-xs font-bold text-[#f9be4b]">{entry.wins}W</span></li>)}</ol>
            : <p className="mt-4 rounded-xl border border-dashed border-white/15 px-3 py-6 text-center text-xs text-[#898997]">No Family Profile scores here yet.</p>}
  </section>;
}
