import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Minus, QrCode, Trophy, Undo2, UserRound } from 'lucide-react';
import { Link } from 'wouter';
import { QRCodeSVG } from 'qrcode.react';
import { finishGameSession, getGameLeaderboard, getGameSession, updateActiveGameSession } from '../lib/static-api';
import type { StoredGameSession } from '../lib/static-api';
import { useGameNight } from '../contexts/GameNightContext';
import type { GameSession, Leaderboard } from '@workspace/api-client-react';
import { useAppAuth } from '../contexts/AppAuthContext';
import { getLiveGameSnapshot, getLiveGameUrl, saveLiveGameSnapshot } from '../lib/live-game';

type ScoreSnapshot = {
  scores: number[];
  scoreDrafts: string[];
  scorecards: Record<string, string>[];
  winnerIndex: number | null;
};

export function GamePlayPage({ slug, sessionId, signedIn }: { slug: string; sessionId: string; signedIn: boolean }) {
  const gameNight = useGameNight();
  const { user } = useAppAuth();
  const [session, setSession] = useState<StoredGameSession>();
  const [leaderboard, setLeaderboard] = useState<Leaderboard>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [leaderboardError, setLeaderboardError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [names, setNames] = useState<string[]>([]);
  const [scores, setScores] = useState<number[]>([]);
  const [scoreDrafts, setScoreDrafts] = useState<string[]>([]);
  const [scorecards, setScorecards] = useState<Record<string, string>[]>([]);
  const [note, setNote] = useState('');
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [gameNightId, setGameNightId] = useState<string | null>(null);
  const [liveShareError, setLiveShareError] = useState('');
  const [liveReady, setLiveReady] = useState(false);
  const [copiedLiveLink, setCopiedLiveLink] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const undoStack = useRef<ScoreSnapshot[]>([]);
  const liveWriteQueue = useRef<Promise<void>>(Promise.resolve());
  const liveWriteVersion = useRef(0);
  const alive = useRef(true);
  const requestVersion = useRef(0);
  const load = async () => {
    const version = ++requestVersion.current;
    setLoading(true); setError('');
    try {
      const game = await getGameSession(sessionId);
      if (!alive.current || version !== requestVersion.current) return;
      if (game.gameSlug !== slug) throw new Error('This session belongs to another game.');
      setSession(game);
      setNames(game.players.map((player) => player.name));
      setScores(game.players.map((player) => player.score ?? 0));
      setScoreDrafts(game.players.map((player) => String(player.score ?? 0)));
      setScorecards(
        game.players.map((player) =>
          Object.fromEntries(
            (game.scorecardFields || []).map((field) => [
              field.id,
              typeof player.scorecard?.[field.id] === 'number'
                ? String(player.scorecard[field.id])
                : '',
            ]),
          ),
        ),
      );
      setSaved(game.status === 'complete');
      setNote(game.note || '');
      setWinnerIndex(game.players.findIndex((player) => player.isWinner));
      undoStack.current = [];
      setCanUndo(false);
      setLiveReady(false);
      setLiveShareError('');
      const savedGameNightLink = window.localStorage.getItem(
        `game-night-session-link-v2:${game.id}`,
      );
      if (savedGameNightLink) {
        try {
          const parsed: unknown = JSON.parse(savedGameNightLink);
          if (
            parsed &&
            typeof parsed === 'object' &&
            'gameNightId' in parsed &&
            typeof parsed.gameNightId === 'string'
          ) {
            setGameNightId(parsed.gameNightId);
          } else {
            setGameNightId(null);
            setLiveShareError('The saved Game Night link for this table is invalid.');
          }
        } catch {
          setGameNightId(null);
          setLiveShareError('The saved Game Night link for this table is invalid.');
        }
      } else {
        setGameNightId(null);
      }
       try { const board = await getGameLeaderboard(slug, game.modeId); if (alive.current && version === requestVersion.current) { setLeaderboard(board); setLeaderboardError(''); } }
      catch { if (alive.current && version === requestVersion.current) setLeaderboardError('Leaderboard could not be refreshed.'); }
    } catch (cause) { if (alive.current && version === requestVersion.current) setError(cause instanceof Error && cause.message.includes('another game') ? cause.message : 'This saved table could not be loaded.'); }
    finally { if (alive.current && version === requestVersion.current) setLoading(false); }
  };
  useEffect(() => { alive.current = signedIn; if (signedIn) void load(); return () => { alive.current = false; requestVersion.current += 1; }; }, [sessionId, slug, signedIn]);
  const playersForSave = useMemo(
    () => session
      ? session.players.map((player, index) => {
        const score = session.strategy === 'winner' ? null : scores[index] ?? 0;
        const isWinner =
          session.strategy === 'winner'
            ? index === winnerIndex
            : session.targetScore
              ? (scores[index] ?? 0) >= session.targetScore
              : session.scoreDirection === 'lowest'
                ? (scores[index] ?? 0) === Math.min(...scores)
                : (scores[index] ?? 0) === Math.max(...scores);
        return {
          ...player,
          name: names[index]?.trim() || player.name,
          score,
          isWinner,
          ...(session.scorecardFields?.length
            ? {
                scorecard: Object.fromEntries(
                  session.scorecardFields.map((field) => [
                    field.id,
                    scorecards[index]?.[field.id] === ''
                      ? null
                      : Number(scorecards[index]?.[field.id]) || 0,
                  ]),
                ),
              }
            : {}),
        };
      })
      : [],
    [session, scores, winnerIndex, names, scorecards],
  );
  useEffect(() => {
    if (!session || loading || saved) return;
    const timer = window.setTimeout(() => {
      void updateActiveGameSession(session.id, {
        players: playersForSave,
        note: note.trim() || null,
      }).catch((cause) => {
        if (alive.current) {
          setError(
            cause instanceof Error
              ? cause.message
              : 'The live score could not be saved in this browser.',
          );
        }
      });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [session, loading, saved, playersForSave, note]);
  useEffect(() => {
    if (!session || loading || !gameNightId || !user?.id) return;
    const writeVersion = ++liveWriteVersion.current;
    const timer = window.setTimeout(() => {
      const write = liveWriteQueue.current
        .catch(() => undefined)
        .then(() =>
          saveLiveGameSnapshot({
            id: session.id,
            gameNightId,
            hostUserId: user.id,
            gameSlug: session.gameSlug,
            gameTitle: session.gameTitle || slug,
            modeName: session.modeName,
            scoreDirection: session.scoreDirection || null,
            players: playersForSave.map((player) => ({
              name: player.name,
              score: player.score,
              isWinner: player.isWinner,
            })),
            startedAt: session.startedAt,
            isLive: !saved,
          }),
        );
      liveWriteQueue.current = write;
      void write
        .then(() => {
          if (alive.current && liveWriteVersion.current === writeVersion) {
            setLiveReady(true);
            setLiveShareError('');
          }
        })
        .catch((cause: unknown) => {
          if (alive.current && liveWriteVersion.current === writeVersion) {
            setLiveShareError(
              cause instanceof Error
                ? cause.message
                : 'The live score could not be shared.',
            );
          }
        });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    session,
    loading,
    gameNightId,
    user?.id,
    slug,
    playersForSave,
    saved,
  ]);
  const pushUndo = () => {
    undoStack.current = [
      ...undoStack.current.slice(-49),
      {
        scores: [...scores],
        scoreDrafts: [...scoreDrafts],
        scorecards: scorecards.map((card) => ({ ...card })),
        winnerIndex,
      },
    ];
    setCanUndo(true);
  };
  const undoLastScore = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    setScores(previous.scores);
    setScoreDrafts(previous.scoreDrafts);
    setScorecards(previous.scorecards);
    setWinnerIndex(previous.winnerIndex);
    setCanUndo(undoStack.current.length > 0);
  };
  const copyLiveLink = async () => {
    if (!session || !gameNightId) return;
    try {
      await navigator.clipboard.writeText(getLiveGameUrl(session.id));
      setCopiedLiveLink(true);
      window.setTimeout(() => setCopiedLiveLink(false), 1500);
    } catch (cause) {
      console.error('Live-game link could not be copied.', cause);
      setLiveShareError('Clipboard access is unavailable. Use the QR code instead.');
    }
  };
  const saveResult = async () => {
    if (!session || saved || saving) return;
    const targetScore = session.targetScore;
    if (typeof targetScore === 'number' && !scores.some((score) => score >= targetScore)) {
      setError(`Keep scoring until someone reaches ${targetScore}.`);
      return;
    }
    setSaving(true); setError('');
    try {
      const result = await finishGameSession(session.id, { note: note.trim() || null, players: session.players.map((player, index) => ({ ...player, name: names[index].trim() || player.name, score: session.strategy === 'winner' ? null : scores[index], ...(session.scorecardFields?.length ? { scorecard: Object.fromEntries(session.scorecardFields.map((field) => [field.id, scorecards[index]?.[field.id] === '' ? null : Number(scorecards[index]?.[field.id]) || 0])) } : {}), isWinner: session.strategy === 'winner' ? index === winnerIndex : session.targetScore ? scores[index] >= session.targetScore : session.scoreDirection === 'lowest' ? scores[index] === Math.min(...scores) : scores[index] === Math.max(...scores) })) });
      const linkKey = `game-night-session-link-v2:${session.id}`;
      const linkedNight = window.localStorage.getItem(linkKey);
      if (linkedNight) {
        const parsed: unknown = JSON.parse(linkedNight);
        if (!parsed || typeof parsed !== 'object' || !('gameNightId' in parsed) || typeof parsed.gameNightId !== 'string') {
          throw new Error('The saved Game Night link for this table is invalid.');
        }
        await gameNight.recordMatch({
          gameNightId: parsed.gameNightId,
          originSessionId: session.id,
          gameSlug: result.gameSlug,
          gameTitle: result.gameTitle || result.gameSlug,
          modeId: result.modeId,
          modeName: result.modeName,
          strategy: result.strategy,
          scoreDirection: result.scoreDirection,
          variation: result.variation,
          note: result.note,
          source: 'live',
          playedAt: result.playedAt,
          players: result.players.map((player) => ({
            name: player.name,
            familyProfileId: player.familyMemberId,
            score: player.score,
            isWinner: player.isWinner,
            isAccountHolder: player.isYou,
          })),
        });
        window.localStorage.removeItem(linkKey);
      }
      if (!alive.current) return;
      setSession(result); setSaved(true);
      try { setLeaderboard(await getGameLeaderboard(slug, session.modeId)); setLeaderboardError(''); }
      catch { setLeaderboardError('Score saved; leaderboard refresh failed.'); }
    } catch { if (alive.current) setError('The score could not be saved. Your table is still here; try again.'); }
    finally { if (alive.current) setSaving(false); }
  };
  if (!signedIn) return <section className="mx-auto flex min-h-[65vh] max-w-xl flex-col items-center justify-center px-5 text-center" data-testid="status-play-sign-in"><h1 className="text-3xl font-semibold">Sign in to open this saved table.</h1><p className="mt-3 text-sm text-[#898997]">Your game sessions belong to your account.</p><Link href="/sign-in" className="mt-6 rounded-xl bg-[#f9be4b] px-5 py-3 text-sm font-bold text-[#171821]" data-testid="link-play-sign-in">Sign in</Link></section>;
  if (loading) return <section className="mx-auto max-w-[980px] px-5 py-16" data-testid="status-play-loading"><div className="h-32 animate-pulse rounded-3xl bg-white/[0.05]" /><div className="mt-5 h-72 animate-pulse rounded-3xl bg-white/[0.05]" /></section>;
  if (error && !session) return <section className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-5 text-center" data-testid="status-play-error"><p className="text-[#ff9b90]">{error}</p><button onClick={() => void load()} className="mt-5 rounded-xl bg-[#f9be4b] px-4 py-2 text-sm font-bold text-[#171821]" data-testid="button-retry-play">Reload saved game</button><Link href={`/game/${slug}`} className="mt-4 text-sm text-[#a2a2ae]" data-testid="link-back-play-guide">Back to guide</Link></section>;
  if (!session) return null;
  const changeScore = (index: number, amount: number) => {
    if (session.strategy === 'winner') return;
    const draft = scoreDrafts[index];
    const current = draft && draft !== '-' ? Number(draft) : (scores[index] ?? 0);
    const next = current + amount;
    if (!Number.isSafeInteger(next)) return;
    const safeNext = session.allowNegativeScores === false ? Math.max(0, next) : next;
    pushUndo();
    setScores((currentScores) => currentScores.map((score, i) => i === index ? safeNext : score));
    setScoreDrafts((currentDrafts) => currentDrafts.map((value, i) => i === index ? String(safeNext) : value));
  };
  const setTypedScore = (index: number, value: string) => {
    if (!/^-?\d*$/.test(value) || (session.allowNegativeScores === false && value.startsWith('-'))) return;
    pushUndo();
    if (value !== '' && value !== '-') {
      const parsed = Number(value);
      if (!Number.isSafeInteger(parsed)) return;
      setScores((current) => current.map((score, i) => i === index ? parsed : score));
    }
    setScoreDrafts((current) => current.map((draft, i) => i === index ? value : draft));
  };
  const settleScoreDraft = (index: number) => {
    const value = scoreDrafts[index];
    if (value === '' || value === '-') {
   pushUndo();
   const normalized = String(scores[index] ?? 0);
      setScoreDrafts((current) => current.map((draft, i) => i === index ? normalized : draft));
      setScores((current) => current.map((score, i) => i === index ? Number(normalized) : score));
    }
  };
  const setScorecardField = (playerIndex: number, fieldId: string, value: string) => {
    if (!/^-?\d*$/.test(value) || (session.allowNegativeScores === false && value.startsWith('-'))) return;
    const parsed = value === '' || value === '-' ? 0 : Number(value);
    if (!Number.isSafeInteger(parsed)) return;
    pushUndo();
    setScorecards((current) => current.map((card, index) => index === playerIndex ? { ...card, [fieldId]: value } : card));
    const total = (session.scorecardFields || []).reduce((sum, field) => {
      const fieldValue = field.id === fieldId ? parsed : Number(scorecards[playerIndex]?.[field.id]) || 0;
      return sum + fieldValue;
    }, 0);
    setScores((current) => current.map((score, index) => index === playerIndex ? total : score));
  };
  const scoreIncrements = session.scoreIncrements?.length ? session.scoreIncrements : [1, 5, 10, 50, 100];
  return <section className="page-enter mx-auto max-w-[980px] px-5 pb-20 pt-10 sm:px-8 sm:pt-14" data-testid="page-game-play">
    <Link href={`/game/${slug}`} className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-[#a2a2ae] hover:text-[#f9be4b]" data-testid="link-play-back-guide"><ArrowLeft size={16} /> Back to guide</Link>
     <div className="grid gap-8 lg:grid-cols-[1fr_310px]"><div><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#42d1b1]">{saved ? 'Completed table' : 'Live scorekeeper'}</p><h1 className="mt-3 text-5xl font-semibold tracking-[-0.08em]" data-testid="text-play-game-title">{session.gameTitle || slug}</h1></div>{!saved && <button type="button" onClick={undoLastScore} disabled={!canUndo} className="mt-1 inline-flex shrink-0 items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-[#c2c0c0] hover:border-[#f9be4b]/40 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Undo the last score change" data-testid="button-undo-live-score"><Undo2 size={15} /> Undo</button>}</div><p className="mt-3 text-sm text-[#898997]" data-testid="text-play-session-status">{session.modeName} · {new Date(session.playedAt || session.startedAt).toLocaleDateString()} · {saved ? 'Saved' : 'In progress'}</p>
         {gameNightId && <div className="mt-5 flex flex-wrap items-center gap-4 rounded-2xl border border-[#42d1b1]/20 bg-[#12201e]/35 p-4" data-testid="panel-live-game-invite">
           {gameNight.isConfigured && liveReady ? <div className="rounded-lg bg-white p-2"><QRCodeSVG value={getLiveGameUrl(session.id)} size={112} level="M" /></div> : <div className="grid h-[128px] w-[128px] place-items-center rounded-lg border border-dashed border-white/15 text-center text-xs text-[#898997]">{gameNight.isConfigured ? 'Preparing live link…' : 'Live sharing needs Supabase'}</div>}
           <div className="min-w-[220px] flex-1"><p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-[#42d1b1]"><QrCode size={14} /> Game Night live invite</p><p className="mt-2 text-sm font-semibold">{gameNight.gameNights.find((night) => night.id === gameNightId)?.name || 'Game Night'} · {session.gameTitle || slug}</p><p className="mt-1 text-xs leading-5 text-[#898997]">Signed-in members can scan this to watch the leaderboard. It refreshes every minute.</p>{liveReady && <button type="button" onClick={() => void copyLiveLink()} className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-[#c2c0c0] hover:border-[#42d1b1]/40" data-testid="button-copy-live-game-link"><Copy size={13} /> {copiedLiveLink ? 'Copied' : 'Copy live link'}</button>}{liveShareError && <p className="mt-2 text-xs text-[#ff9b90]" role="alert" data-testid="status-live-game-share-error">{liveShareError}</p>}</div>
         </div>}
         {!saved && <label className="mt-6 block text-[10px] font-bold uppercase tracking-[0.14em] text-[#898997]">Table note<textarea value={note} onChange={(event) => setNote(event.target.value)} maxLength={1000} placeholder="Leave a note for your family history…" className="mt-2 min-h-20 w-full rounded-xl border border-white/10 bg-[#12131a] px-3 py-2.5 text-sm font-normal normal-case tracking-normal text-[#f7f0e4] outline-none placeholder:text-[#777984] focus:border-[#f9be4b]/50" data-testid="input-play-note" /></label>}
         {session.variation && <p className="mt-3 inline-flex rounded-full border border-white/10 px-3 py-1.5 text-xs text-[#c2c0c0]">Variation · {session.variation}</p>}
         <div className="mt-8 space-y-3">{session.players.map((player, index) => <article key={`${index}-${player.name}`} className={`rounded-2xl border p-4 sm:p-5 ${player.isYou ? 'border-[#f9be4b]/35 bg-[#302718]/45' : 'border-white/[0.09] bg-[#171821]/75'}`} data-testid={`card-play-player-${index}`}><div className="flex flex-col gap-4"><div className="min-w-0"><label className="mb-2 block text-[10px] font-bold uppercase tracking-[0.16em] text-[#777984]">{player.isYou ? 'Your score' : player.familyMemberId ? (gameNight.currentNightId ? 'Game Night profile score' : 'Family profile score') : `Guest · Player ${index + 1}`}</label><input value={names[index] || ''} disabled={saved || Boolean(player.familyMemberId)} onChange={(event) => setNames((current) => current.map((name, i) => i === index ? event.target.value : name))} className="w-full bg-transparent text-lg font-semibold outline-none disabled:text-[#c2c0c0]" aria-label={`Player ${index + 1} name`} data-testid={`input-play-player-name-${index}`} />{player.familyMemberId && <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#42d1b1]" data-testid={`text-play-family-member-${index}`}>{gameNight.currentNightId ? 'Game Night profile' : 'Saved family profile'}</p>}</div>{session.strategy === 'winner' ? <button type="button" disabled={saved} onClick={() => { pushUndo(); setWinnerIndex(winnerIndex === index ? null : index); }} className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold ${winnerIndex === index ? 'bg-[#f9be4b] text-[#171821]' : 'border border-white/10 text-[#a2a2ae]'} disabled:opacity-50`} data-testid={`button-play-winner-${index}`}><UserRound size={15} /> {winnerIndex === index ? 'Winner' : 'Mark winner'}</button> : session.scorecardFields?.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{session.scorecardFields.map((field) => <label key={field.id} className="rounded-xl border border-white/[0.08] bg-[#12131a] p-3 text-[10px] font-bold uppercase tracking-[0.12em] text-[#898997]">{field.name}<input type="number" step="1" value={scorecards[index]?.[field.id] ?? ''} disabled={saved} onChange={(event) => setScorecardField(index, field.id, event.target.value)} className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-[#171821] px-3 text-base font-mono normal-case tracking-normal text-[#f7f0e4] outline-none focus:border-[#f9be4b]/50 disabled:opacity-60" aria-label={`${field.name} score for ${names[index]}`} data-testid={`input-scorecard-${field.id}-${index}`} /></label>)}<div className="flex items-center justify-between rounded-xl border border-[#f9be4b]/20 bg-[#302718]/35 p-3"><span className="text-xs font-bold uppercase tracking-[0.12em] text-[#898997]">Total score</span><span className="font-mono text-2xl font-bold text-[#f9be4b]" data-testid={`text-score-total-${index}`}>{scores[index]}</span></div></div> : <div className="flex flex-wrap items-center gap-2"><button disabled={saved} onClick={() => changeScore(index, -1)} className="grid h-10 w-10 place-items-center rounded-xl bg-white/[0.07] text-[#a2a2ae] disabled:opacity-30" aria-label={`Subtract point from ${names[index]}`} data-testid={`button-play-minus-${index}`}><Minus size={17} /></button><input value={scoreDrafts[index] ?? String(scores[index])} disabled={saved} onChange={(event) => setTypedScore(index, event.target.value)} onBlur={() => settleScoreDraft(index)} inputMode="numeric" pattern="-?[0-9]*" className="h-12 w-[5.5rem] rounded-xl border border-[#f9be4b]/20 bg-[#12131a] px-2 text-center font-mono text-2xl font-bold text-[#f9be4b] outline-none focus:border-[#f9be4b]/60 disabled:opacity-60" aria-label={`Score for ${names[index]}`} data-testid={`input-play-score-${index}`} />{scoreIncrements.map((amount) => <button key={amount} disabled={saved} onClick={() => changeScore(index, amount)} className={`min-w-9 rounded-lg px-2 py-2 text-xs font-bold transition-colors disabled:opacity-30 ${amount === 1 ? 'bg-[#f9be4b] text-[#171821]' : 'border border-white/10 bg-white/[0.05] text-[#c2c0c0] hover:border-[#f9be4b]/40 hover:text-[#f9be4b]'}`} aria-label={`Add ${amount} points to ${names[index]}`} data-testid={`button-play-plus-${amount}-${index}`}>+{amount}</button>)}</div>}</div></article>)}</div>
      {error && <p role="alert" className="mt-4 text-sm text-[#ff9b90]" data-testid="status-play-save-error">{error}</p>}
       {saved ? <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#42d1b1]/25 bg-[#42d1b1]/[0.07] p-4 text-sm text-[#42d1b1]" data-testid="status-play-saved"><Check size={16} /> Final result saved{session.winnerName ? ` · ${session.winnerName} won` : ''}</div> : <button onClick={() => void saveResult()} disabled={saving || (session.strategy === 'winner' && winnerIndex === null)} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#f9be4b] py-4 text-sm font-bold text-[#171821] disabled:opacity-50" data-testid="button-finish-game">{saving ? 'Saving final result…' : 'Finish and save game'} <Check size={16} /></button>}
    </div>
     <aside className="rounded-2xl border border-white/[0.09] bg-[#171821]/75 p-5" data-testid="panel-leaderboard"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#f9be4b]">Hall of the table</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.05em]">Leaderboard</h2><p className="mt-1 text-xs text-[#898997]">{session.modeName}</p>{leaderboardError && <p className="mt-3 text-xs text-[#ff9b90]" role="alert" data-testid="status-leaderboard-error">{leaderboardError}</p>}{leaderboard?.entries.length ? <ol className="mt-5 space-y-2">{leaderboard.entries.map((entry, index) => <li key={`${entry.id}-${index}`} className="flex items-center gap-3 rounded-xl bg-[#12131a] p-3" data-testid={`row-leaderboard-${index}`}><span className="grid h-7 w-7 place-items-center rounded-lg bg-[#f9be4b]/10 font-mono text-xs font-bold text-[#f9be4b]">{index + 1}</span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{entry.username}</p><p className="text-[10px] text-[#777984]">{entry.familyMemberId ? 'Family profile' : 'Account'} · {entry.gamesPlayed} played · {entry.wins} wins</p></div><span className="font-mono font-bold">{entry.score ?? 'W'}</span></li>)}</ol> : leaderboardError ? <button onClick={() => { setLeaderboardError(''); void getGameLeaderboard(slug, session.modeId).then(setLeaderboard).catch(() => setLeaderboardError('Leaderboard could not be refreshed.')); }} className="mt-4 text-xs font-semibold text-[#f9be4b]" data-testid="button-retry-leaderboard">Try leaderboard again</button> : <div className="mt-5 rounded-xl border border-dashed border-white/15 px-4 py-7 text-center text-sm text-[#898997]" data-testid="empty-leaderboard"><Trophy className="mx-auto mb-3 text-[#f9be4b]" size={21} />No scores on the board yet.</div>}</aside></div>
  </section>;
}