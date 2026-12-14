import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Check, ChevronDown, ChevronRight, FilePlus2, FolderPlus, LockKeyhole, Plus, Search, Trash2, Upload } from 'lucide-react';
import type { Game, GameCategory, ScorekeeperMode } from '../data/games';
import type { InventoryItem } from '../data/catalog';
import { slugify, variationSlug } from '../data/catalog';
import { ArticleMarkdown } from './ArticleMarkdown';
import { getGameArticleMarkdown, saveGameArticleMarkdown } from '../lib/article-content';
import { exportCatalogBackup, restoreCatalogBackup } from '../lib/static-api';
import type { CatalogBackup } from '@workspace/api-client-react';

type Selection =
  | { kind: 'category'; slug: string }
  | { kind: 'game'; slug: string }
  | { kind: 'variation'; gameSlug: string; variationSlug: string };

type Props = {
  categories: Record<string, GameCategory>;
  primaryCategories: string[];
  games: Game[];
  inventory: Record<string, InventoryItem[]>;
  catalogSaveState: 'saved' | 'saving' | 'error';
  catalogSyncConfigured: boolean;
  onRetryCatalogSave: () => void;
  unlocked: boolean;
  onUnlock: (password: string) => Promise<boolean>;
  onClose: () => void;
  onAddCategory: (input: Omit<GameCategory, 'slug'> & { slug?: string; parentSlug?: string; primary?: boolean }) => void;
  onUpdateCategory: (slug: string, patch: Partial<GameCategory> & { parentSlug?: string | null }) => void;
  onRemoveCategory: (slug: string) => void;
  onAddGame: (game: Game) => void;
  onUpdateGame: (slug: string, patch: Partial<Game>) => void;
  onRemoveGame: (slug: string) => void;
  onAddInventory: (gameSlug: string, item: InventoryItem) => void;
  onUploadImage: (file: File) => Promise<string>;
  onRemoveInventory: (gameSlug: string, itemId: string) => void;
  onReset: () => void;
};

function variationArticleKey(label: string) {
  return variationSlug(label);
}

function descendantsOf(categories: Record<string, GameCategory>, slug: string): Set<string> {
  const found = new Set<string>();
  const visit = (current: string) => {
    for (const child of categories[current]?.children || []) {
      if (found.has(child)) continue;
      found.add(child);
      visit(child);
    }
  };
  visit(slug);
  return found;
}

function matches(query: string, values: Array<string | undefined>) {
  const needle = query.trim().toLocaleLowerCase();
  return !needle || values.some((value) => value?.toLocaleLowerCase().includes(needle));
}

export function WikiAdminPanel(props: Props) {
  const [selection, setSelection] = useState<Selection | null>(
    () => props.games[0] ? { kind: 'game', slug: props.games[0].slug } : props.primaryCategories[0] ? { kind: 'category', slug: props.primaryCategories[0] } : null,
  );
  const [query, setQuery] = useState('');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [adding, setAdding] = useState<'category' | 'game' | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newParent, setNewParent] = useState('');
  const [newCategoryColor, setNewCategoryColor] = useState('#42d1b1');
  const [editorError, setEditorError] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [newVariation, setNewVariation] = useState('');
  const [newModeName, setNewModeName] = useState('');
  const [newModeStrategy, setNewModeStrategy] = useState<'points' | 'winner'>('points');
  const [newModeDirection, setNewModeDirection] = useState<'highest' | 'lowest'>('highest');
  const [newScorecardFieldNames, setNewScorecardFieldNames] = useState<Record<string, string>>({});
  const [newScoreIncrements, setNewScoreIncrements] = useState<Record<string, string>>({});
  const [inventoryName, setInventoryName] = useState('');
  const [inventoryDescription, setInventoryDescription] = useState('');
  const [inventoryBusy, setInventoryBusy] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const categories = Object.values(props.categories).sort((a, b) => a.name.localeCompare(b.name));

  const selectedGame = selection?.kind === 'game'
    ? props.games.find((game) => game.slug === selection.slug)
    : selection?.kind === 'variation'
      ? props.games.find((game) => game.slug === selection.gameSlug)
      : undefined;
  const selectedCategory = selection?.kind === 'category' ? props.categories[selection.slug] : undefined;
  const selectedVariation = selection?.kind === 'variation'
    ? selectedGame?.variations?.find((label) => variationArticleKey(label) === selection.variationSlug)
    : undefined;

  const searchResults = useMemo(() => {
    const results: Array<{ key: string; label: string; parent: string; selection: Selection }> = [];
    for (const category of Object.values(props.categories)) {
      if (matches(query, [category.name, category.description])) {
        results.push({ key: `category:${category.slug}`, label: category.name, parent: 'Category', selection: { kind: 'category', slug: category.slug } });
      }
    }
    for (const game of props.games) {
      if (matches(query, [game.title, game.description, game.eyebrow, ...game.alternateNames])) {
        results.push({ key: `game:${game.slug}`, label: game.title, parent: 'Game article', selection: { kind: 'game', slug: game.slug } });
      }
      for (const variation of game.variations || []) {
        const key = variationArticleKey(variation);
        if (matches(query, [variation, game.title, game.variationArticles?.[key]])) {
          results.push({ key: `variation:${game.slug}:${key}`, label: variation, parent: game.title, selection: { kind: 'variation', gameSlug: game.slug, variationSlug: key } });
        }
      }
    }
    return results.sort((a, b) => a.label.localeCompare(b.label));
  }, [props.categories, props.games, query]);

  const exportBackup = async () => {
    try {
      const backup = await exportCatalogBackup();
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'game-night-catalog-backup.json';
      link.click();
      URL.revokeObjectURL(url);
      setBackupNotice('Catalog backup downloaded.');
    } catch (error) {
      console.error('Catalog backup could not be exported.', error);
      setBackupNotice('Catalog backup could not be exported.');
    }
  };

  const importBackup = async (file?: File) => {
    if (!file) return;
    try {
      const backup = JSON.parse(await file.text()) as CatalogBackup;
      if (backup.schemaVersion !== 1 || !backup.catalog || !Array.isArray(backup.catalog.games)) {
        throw new Error('Invalid catalog backup');
      }
      if (!window.confirm('Restore this catalog backup? It replaces the current catalog.')) return;
      await restoreCatalogBackup(backup);
      setBackupNotice('Catalog restored. Reloading the guide…');
      window.setTimeout(() => window.location.reload(), 700);
    } catch (error) {
      console.error('Catalog backup could not be imported.', error);
      setBackupNotice('This file is not a valid catalog backup.');
    } finally {
      if (importInput.current) importInput.current.value = '';
    }
  };

  const unlock = async () => {
    try {
      await props.onUnlock(password);
      setPasswordError('');
    } catch {
      setPasswordError('Enter a password to unlock the local editor.');
    }
  };

  const createPage = () => {
    const title = newTitle.trim();
    if (!title) return;
    const slug = slugify(title);
    if (adding === 'category') {
      if (props.categories[slug]) {
        setEditorError('A category with that name already exists.');
        return;
      }
      props.onAddCategory({
        slug,
        name: title,
        description: 'A shelf for good games.',
        color: newCategoryColor,
        children: [],
        parentSlug: newParent || undefined,
        primary: !newParent,
      });
      setSelection({ kind: 'category', slug });
    } else {
      if (props.games.some((game) => game.slug === slug)) {
        setEditorError('An article with that title already exists.');
        return;
      }
      const game: Game = {
        slug,
        title,
        alternateNames: [],
        categorySlugs: newParent ? [newParent] : [],
        eyebrow: 'Field note',
        description: '',
        players: '',
        setup: '',
        age: '',
        duration: '',
        equipment: [],
        objective: '',
        rules: [],
        accent: '#f9be4b',
        icon: '?',
        articleMarkdown: saveGameArticleMarkdown(''),
        variationArticles: {},
        scorekeeperModes: [{ id: 'points', name: 'Points game', strategy: 'points', direction: 'highest' }],
        variations: [],
      };
      props.onAddGame(game);
      setSelection({ kind: 'game', slug });
    }
    setNewTitle('');
    setNewParent('');
    setAdding(null);
    setEditorError('');
  };

  const addVariation = () => {
    if (!selectedGame || !newVariation.trim()) return;
    const label = newVariation.trim();
    const key = variationArticleKey(label);
    if (!key || (selectedGame.variations || []).some((item) => variationArticleKey(item) === key)) {
      setEditorError('Give this variation a distinct name.');
      return;
    }
    props.onUpdateGame(selectedGame.slug, {
      variations: [...(selectedGame.variations || []), label],
      variationArticles: { ...(selectedGame.variationArticles || {}), [key]: '' },
    });
    setSelection({ kind: 'variation', gameSlug: selectedGame.slug, variationSlug: key });
    setNewVariation('');
    setEditorError('');
  };

  const addScorekeeperMode = () => {
    if (!selectedGame || !newModeName.trim()) return;
    const name = newModeName.trim();
    const id = slugify(name);
    const modes = selectedGame.scorekeeperModes || [];
    if (modes.some((mode) => mode.id === id)) {
      setEditorError('A scorekeeper mode with that name already exists.');
      return;
    }
    const mode: ScorekeeperMode = newModeStrategy === 'points'
      ? { id, name, strategy: 'points', direction: newModeDirection, scoreIncrements: [1, 5, 10, 50, 100], allowNegativeScores: true }
      : { id, name, strategy: 'winner' };
    props.onUpdateGame(selectedGame.slug, { scorekeeperModes: [...modes, mode] });
    setNewModeName('');
    setEditorError('');
  };

  const updateScorekeeperMode = (modeId: string, patch: Partial<ScorekeeperMode>) => {
    if (!selectedGame) return;
    props.onUpdateGame(selectedGame.slug, {
      scorekeeperModes: (selectedGame.scorekeeperModes || []).map((mode) =>
        mode.id === modeId ? { ...mode, ...patch } : mode,
      ),
    });
  };

  const addScorecardField = (mode: ScorekeeperMode) => {
    if (!selectedGame) return;
    const name = (newScorecardFieldNames[mode.id] || '').trim();
    if (!name) return;
    const fields = mode.scorecardFields || [];
    const baseId = slugify(name);
    const id = fields.some((field) => field.id === baseId) ? `${baseId}-${fields.length + 1}` : baseId;
    updateScorekeeperMode(mode.id, { scorecardFields: [...fields, { id, name }] });
    setNewScorecardFieldNames((current) => ({ ...current, [mode.id]: '' }));
    setEditorError('');
  };

  const addScoreIncrement = (mode: ScorekeeperMode) => {
    const value = Number(newScoreIncrements[mode.id]);
    if (!Number.isSafeInteger(value) || value <= 0 || value > 10000) {
      setEditorError('Score increments must be whole numbers from 1 to 10,000.');
      return;
    }
    const increments = mode.scoreIncrements || [1, 5, 10, 50, 100];
    if (increments.includes(value)) {
      setEditorError('That score increment is already available.');
      return;
    }
    if (increments.length >= 6) {
      setEditorError('A scorekeeper can have up to six quick-add increments.');
      return;
    }
    updateScorekeeperMode(mode.id, { scoreIncrements: [...increments, value].sort((a, b) => a - b) });
    setNewScoreIncrements((current) => ({ ...current, [mode.id]: '' }));
    setEditorError('');
  };

  const updateVariationLabel = (oldLabel: string, nextLabel: string) => {
    if (!selectedGame) return;
    const label = nextLabel.trim();
    const oldKey = variationArticleKey(oldLabel);
    const nextKey = variationArticleKey(label);
    if (!nextKey || (nextKey !== oldKey && (selectedGame.variations || []).some((item) => variationArticleKey(item) === nextKey))) return;
    const articles = { ...(selectedGame.variationArticles || {}) };
    if (oldKey !== nextKey) {
      articles[nextKey] = articles[oldKey] || '';
      delete articles[oldKey];
    }
    props.onUpdateGame(selectedGame.slug, {
      variations: (selectedGame.variations || []).map((item) => item === oldLabel ? label : item),
      variationArticles: articles,
    });
    if (selection?.kind === 'variation' && selection.variationSlug === oldKey) {
      setSelection({ kind: 'variation', gameSlug: selectedGame.slug, variationSlug: nextKey });
    }
  };

  const removeVariation = (label: string) => {
    if (!selectedGame) return;
    const key = variationArticleKey(label);
    const articles = { ...(selectedGame.variationArticles || {}) };
    delete articles[key];
    props.onUpdateGame(selectedGame.slug, {
      variations: (selectedGame.variations || []).filter((item) => item !== label),
      variationArticles: articles,
    });
    if (selection?.kind === 'variation' && selection.variationSlug === key) {
      setSelection({ kind: 'game', slug: selectedGame.slug });
    }
  };

  const updateVariationArticle = (markdown: string) => {
    if (!selectedGame || selection?.kind !== 'variation') return;
    props.onUpdateGame(selectedGame.slug, {
      variationArticles: { ...(selectedGame.variationArticles || {}), [selection.variationSlug]: markdown },
    });
  };

  const createInventoryItem = async (file?: File) => {
    if (!selectedGame || !inventoryName.trim()) return;
    setInventoryBusy(true);
    try {
      const imagePath = file ? await props.onUploadImage(file) : undefined;
      const item: InventoryItem = {
        id: `${selectedGame.slug}-${Date.now()}`,
        name: inventoryName.trim(),
        description: inventoryDescription.trim() || 'Table item',
        ...(imagePath ? { imagePath } : {}),
      };
      props.onAddInventory(selectedGame.slug, item);
      setInventoryName('');
      setInventoryDescription('');
    } catch (error) {
      console.error('Inventory item could not be added.', error);
      setEditorError('The item could not be added. Check the image and try again.');
    } finally {
      setInventoryBusy(false);
      if (imageInput.current) imageInput.current.value = '';
    }
  };

  const parentOf = (slug: string) => Object.values(props.categories).find((category) => category.children?.includes(slug))?.slug || '';

  return (
    <section className="page-enter mx-auto max-w-[1440px] px-4 pb-16 pt-6 sm:px-8" data-testid="page-admin">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#42d1b1]">Game night :D · editorial</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.06em]">Wiki workspace</h1>
          <p className="mt-1 text-sm text-[#898997]">Browse the page tree, search the catalog, and edit articles in place.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-white/10 px-3 py-1.5 text-xs text-[#a2a2ae]" role="status" data-testid="status-catalog-save">
            {props.catalogSaveState === 'saving' ? 'Saving…' : props.catalogSaveState === 'error' ? 'Save failed' : props.catalogSyncConfigured ? 'Shared catalog' : 'Browser catalog'}
          </span>
          {props.catalogSaveState === 'error' && <button type="button" onClick={props.onRetryCatalogSave} className="rounded-lg border border-[#ff9b90]/30 px-3 py-2 text-xs text-[#ff9b90]">Retry save</button>}
          <button type="button" onClick={props.onClose} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-[#a2a2ae] hover:text-white" data-testid="button-close-admin"><ArrowLeft size={14} /> Exit editor</button>
        </div>
      </header>

      {!props.unlocked ? (
        <div className="mx-auto mt-20 max-w-sm rounded-2xl border border-white/[0.09] bg-[#171821] p-6 text-center">
          <LockKeyhole className="mx-auto text-[#f9be4b]" size={30} />
          <h2 className="mt-4 text-xl font-semibold">Unlock the wiki editor</h2>
          <p className="mt-2 text-sm leading-6 text-[#898997]">Sign-in and Supabase RLS control shared publishing permissions.</p>
          <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void unlock()} placeholder="Editor password" className="admin-input mt-5 w-full" aria-label="Admin password" data-testid="input-admin-password" />
          {passwordError && <p className="mt-2 text-left text-xs text-[#ff9b90]">{passwordError}</p>}
          <button type="button" onClick={() => void unlock()} className="admin-action mt-3 w-full justify-center" data-testid="button-unlock-admin"><LockKeyhole size={15} /> Open workspace</button>
        </div>
      ) : (
        <div className="grid min-h-[78vh] overflow-hidden rounded-2xl border border-white/[0.09] bg-[#12131a] lg:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="border-b border-white/[0.08] bg-[#15161e] p-4 lg:border-b-0 lg:border-r">
            <label className="relative block">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#777984]" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search pages…" className="admin-input w-full pl-9" aria-label="Search wiki pages" data-testid="input-admin-search" />
            </label>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button type="button" onClick={() => { setAdding('category'); setNewTitle(''); setEditorError(''); }} className="admin-action justify-center" data-testid="button-new-category"><FolderPlus size={14} /> Category</button>
              <button type="button" onClick={() => { setAdding('game'); setNewTitle(''); setEditorError(''); }} className="admin-action justify-center" data-testid="button-new-article"><FilePlus2 size={14} /> Article</button>
            </div>

            {adding && <div className="mt-3 rounded-xl border border-[#42d1b1]/20 bg-[#42d1b1]/[0.04] p-3">
              <p className="mb-2 text-xs font-bold text-[#42d1b1]">New {adding === 'category' ? 'category' : 'game article'}</p>
              <input value={newTitle} onChange={(event) => setNewTitle(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && createPage()} placeholder="Page title" className="admin-input w-full" data-testid="input-new-page-title" />
              {adding === 'category' && <><select value={newParent} onChange={(event) => setNewParent(event.target.value)} className="admin-input mt-2 w-full" aria-label="Parent category"><option value="">Top-level category</option>{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select><input type="color" value={newCategoryColor} onChange={(event) => setNewCategoryColor(event.target.value)} className="admin-input mt-2 h-10 w-full p-1" aria-label="New category color" /></>}
              {adding === 'game' && <select value={newParent} onChange={(event) => setNewParent(event.target.value)} className="admin-input mt-2 w-full" aria-label="Parent category"><option value="">No category</option>{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select>}
              <div className="mt-2 flex gap-2"><button type="button" onClick={createPage} disabled={!newTitle.trim()} className="admin-action flex-1 justify-center disabled:opacity-40">Create page</button><button type="button" onClick={() => setAdding(null)} className="rounded-lg border border-white/10 px-3 text-xs">Cancel</button></div>
            </div>}

            <div className="mt-5 flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#777984]">{query ? 'Search results' : 'Page tree'}</p>
              <span className="font-mono text-[10px] text-[#666875]">{searchResults.length}</span>
            </div>
            <nav className="mt-2 max-h-[58vh] space-y-1 overflow-y-auto" aria-label="Wiki page tree">
              {query ? searchResults.map((result) => <button key={result.key} type="button" onClick={() => setSelection(result.selection)} className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left hover:bg-white/[0.05] ${JSON.stringify(selection) === JSON.stringify(result.selection) ? 'bg-[#42d1b1]/10 text-[#42d1b1]' : 'text-[#d2d0d0]'}`} data-testid={`admin-search-result-${result.key}`}><BookOpen size={14} className="mt-0.5 shrink-0" /><span className="min-w-0 flex-1 truncate text-sm">{result.label}<span className="block truncate text-[10px] text-[#777984]">{result.parent}</span></span></button>) : categories.map((category) => {
                const games = props.games.filter((game) => game.categorySlugs.includes(category.slug));
                const children = (category.children || []).map((slug) => props.categories[slug]).filter((item): item is GameCategory => Boolean(item));
                const isActive = selection?.kind === 'category' && selection.slug === category.slug;
                return <div key={category.slug} className="space-y-0.5">
                  <button type="button" onClick={() => setSelection({ kind: 'category', slug: category.slug })} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-white/[0.05] ${isActive ? 'bg-[#42d1b1]/10 text-[#42d1b1]' : 'text-[#dedcda]'}`} data-testid={`admin-tree-category-${category.slug}`}>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: category.color }} />{category.name}<span className="ml-auto font-mono text-[10px] text-[#666875]">{games.length}</span>
                  </button>
                  <div className="ml-3 border-l border-white/[0.08] pl-2">
                    {children.map((child) => <button key={child.slug} type="button" onClick={() => setSelection({ kind: 'category', slug: child.slug })} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#a2a2ae] hover:bg-white/[0.05] hover:text-white"><ChevronRight size={12} />{child.name}</button>)}
                    {games.map((game) => <div key={game.slug}>
                      <button type="button" onClick={() => setSelection({ kind: 'game', slug: game.slug })} className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-white/[0.05] ${selection?.kind === 'game' && selection.slug === game.slug ? 'text-[#f9be4b]' : 'text-[#a2a2ae]'}`} data-testid={`admin-tree-game-${game.slug}`}><BookOpen size={12} />{game.title}</button>
                      {(game.variations || []).map((variation) => <button key={variation} type="button" onClick={() => setSelection({ kind: 'variation', gameSlug: game.slug, variationSlug: variationArticleKey(variation) })} className={`ml-5 flex w-[calc(100%-1.25rem)] items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] hover:bg-white/[0.05] ${selection?.kind === 'variation' && selection.gameSlug === game.slug && selection.variationSlug === variationArticleKey(variation) ? 'text-[#42d1b1]' : 'text-[#777984]'}`} data-testid={`admin-tree-variation-${game.slug}-${variationArticleKey(variation)}`}><span className="h-1 w-1 rounded-full bg-current" />{variation}</button>)}
                    </div>)}
                  </div>
                </div>;
              })}
              {!searchResults.length && <p className="px-2 py-5 text-xs text-[#777984]">No matching pages.</p>}
            </nav>
            <details className="mt-5 border-t border-white/[0.08] pt-3">
              <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#898997]"><ChevronDown size={13} /> Catalog tools</summary>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void exportBackup()} className="admin-action"><Upload size={13} /> Export</button>
                <button type="button" onClick={() => importInput.current?.click()} className="admin-action"><Upload size={13} /> Import</button>
                <input ref={importInput} type="file" accept="application/json,.json" className="hidden" onChange={(event) => void importBackup(event.target.files?.[0])} />
                <button type="button" onClick={() => { if (window.confirm('Replace the shared catalog with starter data?')) props.onReset(); }} className="rounded-lg border border-white/10 px-2.5 py-2 text-[10px] text-[#ff9b90]"><Trash2 size={12} className="mr-1 inline" />Reset</button>
              </div>
              {backupNotice && <p role="status" className="mt-2 text-[10px] text-[#42d1b1]">{backupNotice}</p>}
            </details>
          </aside>

          <main className="min-w-0 p-5 sm:p-8 lg:p-10">
            {props.catalogSyncConfigured && props.catalogSaveState === 'error' && <div className="mb-6 flex items-center gap-2 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.05] px-4 py-3 text-xs text-[#ffb5ac]" role="alert"><span>Shared catalog save failed. Check your admin claim and Supabase connection.</span><button type="button" onClick={props.onRetryCatalogSave} className="ml-auto underline">Retry</button></div>}
            {editorError && <div className="mb-5 rounded-xl border border-[#ff9b90]/20 bg-[#ff9b90]/[0.05] px-4 py-3 text-xs text-[#ffb5ac]" role="alert">{editorError}<button type="button" className="ml-3 underline" onClick={() => setEditorError('')}>Dismiss</button></div>}
            {selectedCategory && <section data-testid="editor-category">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#42d1b1]">Category page · {selectedCategory.slug}</p>
              <h2 className="mt-2 text-4xl font-semibold tracking-[-0.07em]">{selectedCategory.name}</h2>
              <div className="mt-8 max-w-3xl space-y-4 rounded-2xl border border-white/[0.08] bg-[#171821]/60 p-5">
                <label className="block text-xs font-semibold text-[#898997]">Page name<input value={selectedCategory.name} onChange={(event) => props.onUpdateCategory(selectedCategory.slug, { name: event.target.value })} className="admin-input mt-2 w-full" data-testid="input-edit-category-name" /></label>
                <label className="block text-xs font-semibold text-[#898997]">Description<textarea value={selectedCategory.description} onChange={(event) => props.onUpdateCategory(selectedCategory.slug, { description: event.target.value })} className="admin-input mt-2 min-h-24 w-full" data-testid="input-edit-category-description" /></label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-xs font-semibold text-[#898997]">Accent color<input type="color" value={selectedCategory.color} onChange={(event) => props.onUpdateCategory(selectedCategory.slug, { color: event.target.value })} className="admin-input mt-2 h-11 w-full p-1" data-testid="input-edit-category-color" /></label>
                  <label className="block text-xs font-semibold text-[#898997]">Parent category<select value={parentOf(selectedCategory.slug)} onChange={(event) => props.onUpdateCategory(selectedCategory.slug, { parentSlug: event.target.value || null })} className="admin-input mt-2 w-full" data-testid="select-edit-category-parent"><option value="">Top-level category</option>{categories.filter((category) => category.slug !== selectedCategory.slug && !descendantsOf(props.categories, selectedCategory.slug).has(category.slug)).map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}</select></label>
                </div>
                <p className="text-[10px] text-[#666875]">URL slug: /category/{selectedCategory.slug}</p>
                <button type="button" onClick={() => { if (window.confirm(`Delete category “${selectedCategory.name}”?`)) { props.onRemoveCategory(selectedCategory.slug); setSelection(null); } }} className="rounded-lg border border-[#ff9b90]/20 px-3 py-2 text-xs text-[#ff9b90]" data-testid="button-delete-category"><Trash2 size={13} className="mr-1 inline" />Delete category</button>
              </div>
            </section>}

            {selectedGame && selection?.kind === 'game' && <section data-testid="editor-game">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#f9be4b]">Game article · {selectedGame.slug}</p>
              <h2 className="mt-2 text-4xl font-semibold tracking-[-0.07em]">{selectedGame.title}</h2>
              <div className="mt-7 grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(280px,.8fr)]">
                <div className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[#898997]">Title<input value={selectedGame.title} onChange={(event) => props.onUpdateGame(selectedGame.slug, { title: event.target.value })} className="admin-input mt-2 w-full" data-testid="input-edit-game-title" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Parent category<select value={selectedGame.categorySlugs[0] || ''} onChange={(event) => props.onUpdateGame(selectedGame.slug, { categorySlugs: event.target.value ? [event.target.value] : [] })} className="admin-input mt-2 w-full" data-testid="select-edit-game-parent">{categories.map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}<option value="">No category</option></select></label>
                    <label className="block text-xs font-semibold text-[#898997] sm:col-span-2">Summary<textarea value={selectedGame.description} onChange={(event) => props.onUpdateGame(selectedGame.slug, { description: event.target.value })} className="admin-input mt-2 min-h-20 w-full" data-testid="input-edit-game-description" /></label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-xs font-semibold text-[#898997]">Eyebrow<input value={selectedGame.eyebrow} onChange={(event) => props.onUpdateGame(selectedGame.slug, { eyebrow: event.target.value })} className="admin-input mt-2 w-full" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Icon / mark<input value={selectedGame.icon} maxLength={3} onChange={(event) => props.onUpdateGame(selectedGame.slug, { icon: event.target.value })} className="admin-input mt-2 w-full" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Accent color<input type="color" value={selectedGame.accent} onChange={(event) => props.onUpdateGame(selectedGame.slug, { accent: event.target.value })} className="admin-input mt-2 h-11 w-full p-1" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Players<input value={selectedGame.players} onChange={(event) => props.onUpdateGame(selectedGame.slug, { players: event.target.value })} className="admin-input mt-2 w-full" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Setup time<input value={selectedGame.setup} onChange={(event) => props.onUpdateGame(selectedGame.slug, { setup: event.target.value })} className="admin-input mt-2 w-full" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Duration<input value={selectedGame.duration} onChange={(event) => props.onUpdateGame(selectedGame.slug, { duration: event.target.value })} className="admin-input mt-2 w-full" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Age<input value={selectedGame.age} onChange={(event) => props.onUpdateGame(selectedGame.slug, { age: event.target.value })} className="admin-input mt-2 w-full" /></label>
                    <label className="block text-xs font-semibold text-[#898997]">Equipment · one item per line<textarea value={selectedGame.equipment.join('\n')} onChange={(event) => props.onUpdateGame(selectedGame.slug, { equipment: event.target.value.split('\n').filter((item) => item.trim()) })} className="admin-input mt-2 min-h-20 w-full" /></label>
                  </div>
                </div>
                <aside className="space-y-5">
                  <section className="rounded-2xl border border-white/[0.08] bg-[#171821]/60 p-4" data-testid="section-scorekeeper-config">
                    <h3 className="mb-1 text-sm font-bold">Scorekeeper Creator</h3>
                    <p className="mb-3 text-[10px] leading-5 text-[#898997]">Configure how scores are entered and what determines the winner.</p>
                    <div className="space-y-3">{(selectedGame.scorekeeperModes || []).map((mode) => <div key={mode.id} className="space-y-3 rounded-xl border border-white/[0.08] bg-[#12131a] p-3" data-testid={`editor-scorekeeper-mode-${mode.id}`}>
                      <div className="flex gap-2">
                        <input value={mode.name} onChange={(event) => updateScorekeeperMode(mode.id, { name: event.target.value })} maxLength={48} className="admin-input min-w-0 flex-1" aria-label={`Mode name ${mode.name}`} data-testid={`input-scorekeeper-name-${mode.id}`} />
                        <button type="button" disabled={(selectedGame.scorekeeperModes || []).length <= 1} onClick={() => props.onUpdateGame(selectedGame.slug, { scorekeeperModes: (selectedGame.scorekeeperModes || []).filter((item) => item.id !== mode.id) })} className="rounded-lg border border-white/10 px-2 text-[#ff9b90] disabled:opacity-30" aria-label={`Remove ${mode.name}`}><Trash2 size={13} /></button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="block text-[10px] font-semibold text-[#898997]">Scoring style<select value={mode.strategy} onChange={(event) => {
                          const strategy = event.target.value as 'points' | 'winner';
                          updateScorekeeperMode(mode.id, strategy === 'points' ? { strategy, direction: mode.direction || 'highest' } : { strategy });
                        }} className="admin-input mt-1 w-full" aria-label={`Scoring style for ${mode.name}`} data-testid={`select-scorekeeper-strategy-${mode.id}`}><option value="points">Points / scorecard</option><option value="winner">Pick a winner</option></select></label>
                        {mode.strategy === 'points' && <label className="block text-[10px] font-semibold text-[#898997]">Winning score<select value={mode.direction || 'highest'} onChange={(event) => updateScorekeeperMode(mode.id, { direction: event.target.value as 'highest' | 'lowest' })} className="admin-input mt-1 w-full" aria-label={`Winning direction for ${mode.name}`}><option value="highest">Highest score wins</option><option value="lowest">Lowest score wins</option></select></label>}
                      </div>
                      {mode.strategy === 'points' && <>
                        <label className="block text-[10px] font-semibold text-[#898997]">Score entry<select value={mode.scorecardFields !== undefined ? 'scorecard' : 'total'} onChange={(event) => updateScorekeeperMode(mode.id, { scorecardFields: event.target.value === 'scorecard' ? (mode.scorecardFields || []) : undefined })} className="admin-input mt-1 w-full" aria-label={`Score entry layout for ${mode.name}`} data-testid={`select-scorekeeper-layout-${mode.id}`}><option value="total">Single total per player</option><option value="scorecard">Custom scorecard with categories</option></select></label>
                        {mode.scorecardFields !== undefined ? <div className="space-y-2 rounded-lg border border-white/[0.07] p-3">
                          <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#42d1b1]">Scorecard categories</p>
                          {mode.scorecardFields.map((field) => <div key={field.id} className="flex gap-2">
                            <input value={field.name} onChange={(event) => updateScorekeeperMode(mode.id, { scorecardFields: mode.scorecardFields?.map((item) => item.id === field.id ? { ...item, name: event.target.value } : item) })} className="admin-input min-w-0 flex-1" aria-label={`Scorecard category ${field.name}`} data-testid={`input-scorecard-field-${mode.id}-${field.id}`} />
                            <button type="button" onClick={() => updateScorekeeperMode(mode.id, { scorecardFields: mode.scorecardFields?.filter((item) => item.id !== field.id) })} className="rounded-lg border border-white/10 px-2 text-[#ff9b90]" aria-label={`Remove scorecard category ${field.name}`}><Trash2 size={13} /></button>
                          </div>)}
                          <div className="flex gap-2">
                            <input value={newScorecardFieldNames[mode.id] || ''} onChange={(event) => setNewScorecardFieldNames((current) => ({ ...current, [mode.id]: event.target.value }))} onKeyDown={(event) => event.key === 'Enter' && addScorecardField(mode)} maxLength={48} placeholder="New category (e.g. Full house)" className="admin-input min-w-0 flex-1" aria-label={`New scorecard category for ${mode.name}`} />
                            <button type="button" onClick={() => addScorecardField(mode)} disabled={!(newScorecardFieldNames[mode.id] || '').trim()} className="admin-action disabled:opacity-40"><Plus size={13} />Add</button>
                          </div>
                        </div> : null}
                        {mode.targetScore !== undefined && <label className="block text-[10px] font-semibold text-[#898997]">Target score<input type="number" min={1} max={1000000} value={mode.targetScore} onChange={(event) => {
                          const targetScore = Number(event.target.value);
                          if (Number.isSafeInteger(targetScore) && targetScore > 0) updateScorekeeperMode(mode.id, { targetScore });
                          else if (!event.target.value) updateScorekeeperMode(mode.id, { targetScore: undefined });
                        }} className="admin-input mt-1 w-full" aria-label={`Target score for ${mode.name}`} data-testid={`input-scorekeeper-target-${mode.id}`} /></label>}
                        {mode.targetScore === undefined && <button type="button" onClick={() => updateScorekeeperMode(mode.id, { targetScore: 100 })} className="text-left text-[10px] font-semibold text-[#f9be4b] hover:underline">+ Add a target score</button>}
                        <div>
                          <p className="text-[10px] font-semibold text-[#898997]">Quick-add buttons</p>
                          <div className="mt-1 flex flex-wrap gap-1.5">{(mode.scoreIncrements || [1, 5, 10, 50, 100]).map((increment) => <span key={increment} className="inline-flex items-center gap-1 rounded-full border border-white/10 px-2 py-1 text-[10px] text-[#c2c0c0]">+{increment}<button type="button" disabled={(mode.scoreIncrements || [1, 5, 10, 50, 100]).length <= 1} onClick={() => updateScorekeeperMode(mode.id, { scoreIncrements: (mode.scoreIncrements || [1, 5, 10, 50, 100]).filter((item) => item !== increment) })} aria-label={`Remove ${increment} point increment`} className="text-[#ff9b90] disabled:opacity-30">×</button></span>)}</div>
                          <div className="mt-2 flex gap-2"><input type="number" min={1} max={10000} value={newScoreIncrements[mode.id] || ''} onChange={(event) => setNewScoreIncrements((current) => ({ ...current, [mode.id]: event.target.value }))} onKeyDown={(event) => event.key === 'Enter' && addScoreIncrement(mode)} placeholder="Custom increment" className="admin-input min-w-0 flex-1" aria-label={`Custom score increment for ${mode.name}`} /><button type="button" onClick={() => addScoreIncrement(mode)} className="admin-action"><Plus size={13} />Add</button></div>
                        </div>
                        <label className="flex items-center gap-2 text-[10px] font-semibold text-[#a2a2ae]"><input type="checkbox" checked={mode.allowNegativeScores ?? true} onChange={(event) => updateScorekeeperMode(mode.id, { allowNegativeScores: event.target.checked })} data-testid={`check-scorekeeper-negative-${mode.id}`} />Allow negative scores (useful for golf-style scoring)</label>
                      </>}
                    </div>)}</div>
                    <div className="mt-3 space-y-2"><input value={newModeName} onChange={(event) => setNewModeName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && addScorekeeperMode()} maxLength={48} placeholder="New mode name" className="admin-input w-full" /><div className="flex gap-2"><select value={newModeStrategy} onChange={(event) => setNewModeStrategy(event.target.value as 'points' | 'winner')} className="admin-input min-w-0 flex-1" aria-label="New mode strategy"><option value="points">Points</option><option value="winner">Winner only</option></select>{newModeStrategy === 'points' && <select value={newModeDirection} onChange={(event) => setNewModeDirection(event.target.value as 'highest' | 'lowest')} className="admin-input" aria-label="New mode direction"><option value="highest">Highest</option><option value="lowest">Lowest</option></select>}<button type="button" onClick={addScorekeeperMode} disabled={!newModeName.trim()} className="admin-action disabled:opacity-40"><Plus size={13} />Add</button></div></div>
                  </section>
                  <section className="rounded-2xl border border-white/[0.08] bg-[#171821]/60 p-4">
                    <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold">Variations</h3><span className="text-[10px] text-[#777984]">Each gets its own article</span></div>
                    <div className="space-y-3">{(selectedGame.variations || []).map((variation) => {
                      const key = variationArticleKey(variation);
                      return <div key={key} className="rounded-xl border border-white/[0.08] bg-[#12131a] p-3">
                        <div className="flex gap-2"><input defaultValue={variation} onBlur={(event) => updateVariationLabel(variation, event.currentTarget.value)} className="admin-input min-w-0 flex-1" aria-label={`Variation name ${variation}`} data-testid={`input-variation-name-${key}`} /><button type="button" onClick={() => setSelection({ kind: 'variation', gameSlug: selectedGame.slug, variationSlug: key })} className="rounded-lg border border-[#42d1b1]/20 px-2 text-xs text-[#42d1b1]" data-testid={`button-edit-variation-${key}`}>Article</button><button type="button" onClick={() => removeVariation(variation)} className="rounded-lg border border-white/10 px-2 text-[#ff9b90]" aria-label={`Remove ${variation}`}><Trash2 size={13} /></button></div>
                        <p className="mt-2 text-[10px] text-[#777984]">/game/{selectedGame.slug}/variation/{key}</p>
                      </div>;
                    })}</div>
                    <div className="mt-3 flex gap-2"><input value={newVariation} onChange={(event) => setNewVariation(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && addVariation()} maxLength={80} placeholder="New variation" className="admin-input min-w-0 flex-1" aria-label="New variation" data-testid="input-new-variation" /><button type="button" onClick={addVariation} disabled={!newVariation.trim()} className="admin-action disabled:opacity-40" data-testid="button-add-variation"><Plus size={14} /> Add</button></div>
                  </section>
                  <details className="rounded-2xl border border-white/[0.08] bg-[#171821]/60 p-4">
                    <summary className="cursor-pointer text-sm font-bold">Table inventory</summary>
                    <div className="mt-3 space-y-2"><input value={inventoryName} onChange={(event) => setInventoryName(event.target.value)} placeholder="Item name" className="admin-input w-full" /><input value={inventoryDescription} onChange={(event) => setInventoryDescription(event.target.value)} placeholder="Description" className="admin-input w-full" /><input ref={imageInput} type="file" accept="image/*" className="block w-full text-xs text-[#898997]" /><button type="button" onClick={() => void createInventoryItem(imageInput.current?.files?.[0])} disabled={!inventoryName.trim() || inventoryBusy} className="admin-action disabled:opacity-40">{inventoryBusy ? 'Saving…' : 'Add inventory item'}</button>
                    {(props.inventory[selectedGame.slug] || []).map((item) => <div key={item.id} className="flex items-center justify-between border-t border-white/[0.08] py-2 text-xs"><span>{item.name}</span><button type="button" onClick={() => props.onRemoveInventory(selectedGame.slug, item.id)} aria-label={`Remove ${item.name}`} className="text-[#ff9b90]"><Trash2 size={13} /></button></div>)}</div>
                  </details>
                  <button type="button" onClick={() => { if (window.confirm(`Delete “${selectedGame.title}” and its catalog inventory?`)) { props.onRemoveGame(selectedGame.slug); setSelection(null); } }} className="rounded-lg border border-[#ff9b90]/20 px-3 py-2 text-xs text-[#ff9b90]" data-testid="button-remove-game"><Trash2 size={13} className="mr-1 inline" />Delete article</button>
                </aside>
              </div>
              <div className="mt-8">
                <label className="block text-xs font-semibold text-[#898997]">Wiki article · Markdown<textarea value={getGameArticleMarkdown(selectedGame)} onChange={(event) => props.onUpdateGame(selectedGame.slug, { articleMarkdown: saveGameArticleMarkdown(event.target.value) })} placeholder="Write the article: headings, paragraphs, lists, links, and images." className="admin-input wiki-article-editor mt-2 w-full resize-y font-mono text-sm leading-7" data-testid="input-article-markdown" /></label>
                <div className="mt-6 rounded-2xl border border-white/[0.08] bg-[#171821] p-5" data-testid="panel-article-preview"><p className="mb-3 text-[10px] font-bold uppercase tracking-[0.15em] text-[#777984]">Reader preview</p><ArticleMarkdown markdown={getGameArticleMarkdown(selectedGame)} compact /></div>
              </div>
            </section>}

            {selectedGame && selection?.kind === 'variation' && selectedVariation !== undefined && <section data-testid="editor-variation">
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#42d1b1]">Variation article · <button type="button" onClick={() => setSelection({ kind: 'game', slug: selectedGame.slug })} className="hover:underline">{selectedGame.title}</button></p>
              <h2 className="mt-2 text-4xl font-semibold tracking-[-0.07em]">{selectedVariation}</h2>
              <p className="mt-2 text-sm text-[#898997]">This article belongs to {selectedGame.title} and is linked from the parent guide, search, and its own URL.</p>
              <div className="mt-7 space-y-6">
                <label className="block text-xs font-semibold text-[#898997]">Variation rules · Markdown<textarea value={selectedGame.variationArticles?.[selection.variationSlug] || ''} onChange={(event) => updateVariationArticle(event.target.value)} placeholder={`# ${selectedVariation}\n\nExplain how this variation changes the base game.`} className="admin-input wiki-article-editor mt-2 w-full resize-y font-mono text-sm leading-7" data-testid="input-variation-article-markdown" /></label>
                <div className="min-h-[240px] rounded-2xl border border-white/[0.08] bg-[#171821] p-5" data-testid="panel-variation-preview"><p className="mb-3 text-[10px] font-bold uppercase tracking-[0.15em] text-[#777984]">Reader preview</p><ArticleMarkdown markdown={selectedGame.variationArticles?.[selection.variationSlug] || ''} compact />{!selectedGame.variationArticles?.[selection.variationSlug]?.trim() && <p className="text-sm text-[#777984]">Add the variation rules to preview the article.</p>}</div>
              </div>
              <button type="button" onClick={() => setSelection({ kind: 'game', slug: selectedGame.slug })} className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-[#a2a2ae]"><ArrowLeft size={13} /> Back to parent article</button>
            </section>}

            {!selectedCategory && !selectedGame && <div className="grid min-h-[50vh] place-items-center text-center"><div><BookOpen className="mx-auto text-[#f9be4b]" size={28} /><h2 className="mt-4 text-2xl font-semibold">Choose a page to edit</h2><p className="mt-2 text-sm text-[#898997]">Select a category, game article, or variation from the page tree.</p></div></div>}
            <footer className="mt-10 border-t border-white/[0.08] pt-4 text-[10px] text-[#666875]"><Check size={12} className="mr-1 inline text-[#42d1b1]" /> Edits save automatically to the catalog. Keep a backup before large revisions.</footer>
          </main>
        </div>
      )}
    </section>
  );
}
