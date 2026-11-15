import { useEffect, useState } from 'react';
import { Eye, EyeOff, Pencil, Save, X } from 'lucide-react';
import type { GameNightOption } from './GameNightSwitcher';

export function FamilyHouseRulesCallout({ gameNight, gameSlug }: { gameNight?: GameNightOption; gameSlug: string }) {
  const [rules, setRules] = useState('');
  const [visible, setVisible] = useState(true);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setRules('');
    setEditing(false);
    if (!gameNight) return;
    let active = true;
    void fetch(`/api/game-nights/${gameNight.id}`, { credentials: 'same-origin', cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Family Rules could not be loaded.');
        return data as { houseRules: Array<{ gameSlug: string; rules: string }> };
      })
      .then((data) => {
        if (!active) return;
        const match = data.houseRules.find((item) => item.gameSlug === gameSlug);
        setRules(match?.rules || '');
        setDraft(match?.rules || '');
        setError('');
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Family Rules could not be loaded.');
      });
    return () => { active = false; };
  }, [gameNight?.id, gameSlug]);

  if (!gameNight) return null;
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/game-nights/${gameNight.id}/house-rules/${encodeURIComponent(gameSlug)}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rules: draft }),
      });
      if (!response.ok && response.status !== 204) {
        const data = await response.json();
        throw new Error(data.error || 'Family Rules could not be saved.');
      }
      setRules(draft.trim());
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Family Rules could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  if (!rules && gameNight.role !== 'host' && !error) return null;
  return <section className="mt-8 rounded-2xl border border-[#f9be4b]/35 bg-[#302718]/55 p-5" data-testid="callout-family-house-rules">
    <div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#f9be4b]">Family Rules · {gameNight.name}</p><h3 className="mt-1 text-lg font-semibold">Our house rules</h3></div><div className="flex gap-2">{rules && <button type="button" onClick={() => setVisible((value) => !value)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#d3bf91]" aria-label={visible ? 'Hide Family Rules' : 'Show Family Rules'} data-testid="button-toggle-house-rules">{visible ? <EyeOff size={14} /> : <Eye size={14} />}</button>}{gameNight.role === 'host' && <button type="button" onClick={() => { setDraft(rules); setEditing((value) => !value); }} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-[#f9be4b]" aria-label="Edit Family Rules" data-testid="button-edit-house-rules">{editing ? <X size={14} /> : <Pencil size={14} />}</button>}</div></div>
    {editing && gameNight.role === 'host' ? <div className="mt-4"><textarea value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={10000} placeholder="What does your table do differently?" className="min-h-28 w-full rounded-xl border border-[#f9be4b]/20 bg-[#171821] p-3 text-sm leading-6 text-[#f7f0e4] outline-none focus:border-[#f9be4b]/60" data-testid="input-house-rules" /><div className="mt-2 flex items-center justify-between"><button type="button" onClick={() => void save()} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-[#f9be4b] px-3 py-2 text-xs font-bold text-[#171821] disabled:opacity-50" data-testid="button-save-house-rules"><Save size={13} /> {busy ? 'Saving…' : 'Save rules'}</button>{rules && <button type="button" onClick={() => { setDraft(''); void save(); }} disabled={busy} className="text-xs font-semibold text-[#d3bf91] hover:text-[#ff9b90]">Remove rules</button>}</div></div> : visible && rules ? <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#f0dfb1]">{rules}</p> : null}
    {error && <p className="mt-3 text-xs text-[#ff9b90]" role="alert" data-testid="status-house-rules-error">{error}</p>}
  </section>;
}
