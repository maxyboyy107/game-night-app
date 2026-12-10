import { useCallback, useEffect, useRef, useState } from 'react';
<<<<<<< HEAD
import { createSeedCatalog, normalizeCatalog, slugify, type CatalogState, type InventoryItem } from '../data/catalog';
import type { Game, GameCategory } from '../data/games';
import { readStoredCatalog, writeStoredCatalog } from '../lib/catalog-storage';
import { useAppAuth } from '../contexts/AppAuthContext';
import { getSupabaseClient, isSupabaseConfigured, type Json } from '../lib/supabase';

export function useCatalog() {
  const { user } = useAppAuth();
  const userId = user?.id;
  const [catalog, setCatalog] = useState<CatalogState>(() => readStoredCatalog());
  const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loaded');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const catalogRef = useRef(catalog);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const saveVersion = useRef(0);

  const loadCatalog = useCallback(async () => {
    try {
      const localCatalog = readStoredCatalog();
      catalogRef.current = localCatalog;
      setCatalog(localCatalog);
      if (isSupabaseConfigured) {
        const client = getSupabaseClient();
        if (!client) throw new Error('Supabase is configured but its client is unavailable.');
        const { data, error } = await client
          .from('catalog_state')
          .select('catalog')
          .eq('id', 'global')
          .maybeSingle();
        if (error) {
          console.error('The global catalog could not be loaded from Supabase.', error);
          setSaveState('error');
          setLoadState('loaded');
          return;
        }
        if (data) {
          const remoteCatalog = normalizeCatalog(data.catalog);
          catalogRef.current = remoteCatalog;
          setCatalog(remoteCatalog);
          try {
            writeStoredCatalog(remoteCatalog);
            setSaveState('saved');
          } catch (storageError) {
            console.error('The Supabase catalog could not be cached in this browser.', storageError);
            setSaveState('error');
          }
        }
      }
      setLoadState('loaded');
    } catch (error) {
      console.error('The local catalog could not be loaded.', error);
      setLoadState('error');
    }
  }, []);

  const queueSave = useCallback((next: CatalogState) => {
    setSaveState('saving');
    try {
      writeStoredCatalog(next);
    } catch (error) {
      console.error('The local catalog could not be saved.', error);
      setSaveState('error');
      return;
    }
    if (!isSupabaseConfigured || !userId) {
      setSaveState('saved');
      return;
    }
    const client = getSupabaseClient();
    const version = ++saveVersion.current;
    saveQueue.current = saveQueue.current
      .catch(() => undefined)
      .then(async () => {
        if (!client) throw new Error('Supabase is configured but its client is unavailable.');
        const catalogJson = JSON.parse(JSON.stringify(next)) as Json;
        const { error } = await client.from('catalog_state').upsert({
          id: 'global',
          catalog: catalogJson,
          updated_by: userId,
        }, { onConflict: 'id' });
        if (error) throw error;
        if (version === saveVersion.current) setSaveState('saved');
      })
      .catch((error: unknown) => {
        console.error('The global catalog could not be saved to Supabase.', error);
        if (version === saveVersion.current) setSaveState('error');
      });
  }, [userId]);

  const update = useCallback((change: (current: CatalogState) => CatalogState) => {
=======
import { saveCatalog } from '@workspace/api-client-react';
import { createSeedCatalog, normalizeCatalog, slugify, type CatalogState, type InventoryItem } from '../data/catalog';
import type { Game, GameCategory } from '../data/games';

const LOCAL_CATALOG_KEY = 'games-io.catalog-cache.v2';

function readLocalCatalog(): { catalog: CatalogState; source: 'cached' | 'starter' } {
  try {
    const serialized = window.localStorage.getItem(LOCAL_CATALOG_KEY);
    if (serialized) return { catalog: normalizeCatalog(JSON.parse(serialized)), source: 'cached' };
  } catch {
    // Storage can be disabled by a browser; the built-in catalog still renders.
  }
  return { catalog: createSeedCatalog(), source: 'starter' };
}

function cacheCatalog(catalog: CatalogState): void {
  try {
    window.localStorage.setItem(LOCAL_CATALOG_KEY, JSON.stringify(catalog));
  } catch {
    // The server remains the source of truth if local storage is unavailable.
  }
}

export function useCatalog() {
  const [initialCatalog] = useState(readLocalCatalog);
  const [catalog, setCatalog] = useState<CatalogState>(initialCatalog.catalog);
  const [fallbackSource, setFallbackSource] = useState<'cached' | 'starter' | 'remote'>(initialCatalog.source);
  const [loadState, setLoadState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const catalogRef = useRef(catalog);
  const catalogLoaded = useRef(false);
  const loadVersion = useRef(0);
  const saveTimer = useRef<number | undefined>(undefined);
  const saveVersion = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  const loadCatalog = useCallback(async () => {
    const version = ++loadVersion.current;
    catalogLoaded.current = false;
    setLoadState('loading');
    try {
      const response = await fetch('/api/catalog', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('Catalog request failed');
      const remoteCatalog = normalizeCatalog(await response.json());
      if (version !== loadVersion.current) return;
      catalogRef.current = remoteCatalog;
      setCatalog(remoteCatalog);
      cacheCatalog(remoteCatalog);
      setFallbackSource('remote');
      catalogLoaded.current = true;
      setLoadState('loaded');
    } catch {
      if (version !== loadVersion.current) return;
      const localFallback = readLocalCatalog();
      catalogRef.current = localFallback.catalog;
      setCatalog(localFallback.catalog);
      setFallbackSource(localFallback.source);
      catalogLoaded.current = true;
      setLoadState('loaded');
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    return () => { loadVersion.current += 1; };
  }, [loadCatalog]);

  const queueSave = useCallback((next: CatalogState) => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current);
    const version = ++saveVersion.current;
    setSaveState('saving');
    saveTimer.current = window.setTimeout(() => {
      saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
        try {
          await saveCatalog(next);
          if (version === saveVersion.current) {
            cacheCatalog(next);
            setFallbackSource('remote');
            setSaveState('saved');
          }
        } catch {
          cacheCatalog(next);
          if (version === saveVersion.current) {
            setFallbackSource((prev) => (prev === 'remote' ? 'cached' : prev));
            setSaveState('saved');
          }
        }
      });
    }, 250);
  }, []);

  const update = useCallback((change: (current: CatalogState) => CatalogState) => {
    if (!catalogLoaded.current) return;
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33
    const next = change(catalogRef.current);
    catalogRef.current = next;
    setCatalog(next);
    queueSave(next);
  }, [queueSave]);

  const resetCatalog = useCallback(() => update(() => createSeedCatalog()), [update]);
  const retrySave = useCallback(() => queueSave(catalogRef.current), [queueSave]);
  const addCategory = useCallback((input: Omit<GameCategory, 'slug'> & { slug?: string; parentSlug?: string; primary?: boolean }) => {
    update((current) => {
      const slug = slugify(input.slug || input.name);
      if (current.categories[slug]) return current;
      const category: GameCategory = { slug, name: input.name.trim(), description: input.description.trim(), color: input.color, children: [] };
      const categories = { ...current.categories, [slug]: category };
      if (input.parentSlug && categories[input.parentSlug]) {
        categories[input.parentSlug] = { ...categories[input.parentSlug], children: [...(categories[input.parentSlug].children || []), slug] };
      }
      return { ...current, categories, primaryCategories: input.primary || !input.parentSlug ? [...current.primaryCategories, slug] : current.primaryCategories };
    });
  }, [update]);
  const removeCategory = useCallback((slug: string) => {
    update((current) => {
      if (!current.categories[slug]) return current;
      const categories = Object.fromEntries(Object.entries(current.categories).filter(([key]) => key !== slug).map(([key, category]) => [key, { ...category, children: category.children?.filter((child) => child !== slug) }])) as Record<string, GameCategory>;
      return {
        ...current,
        categories,
        primaryCategories: current.primaryCategories.filter((item) => item !== slug),
        games: current.games.map((game) => ({ ...game, categorySlugs: game.categorySlugs.filter((item) => item !== slug) })),
      };
    });
  }, [update]);
  const addGame = useCallback((game: Game) => update((current) => current.games.some((item) => item.slug === game.slug) ? current : { ...current, games: [...current.games, game] }), [update]);
  const updateGame = useCallback((slug: string, patch: Partial<Game>) => update((current) => ({ ...current, games: current.games.map((game) => game.slug === slug ? { ...game, ...patch } : game) })), [update]);
  const removeGame = useCallback((slug: string) => update((current) => {
    const inventory = { ...current.inventory };
    delete inventory[slug];
    return { ...current, games: current.games.filter((game) => game.slug !== slug), inventory };
  }), [update]);
  const addInventoryItem = useCallback((gameSlug: string, item: InventoryItem) => update((current) => ({ ...current, inventory: { ...current.inventory, [gameSlug]: [...(current.inventory[gameSlug] || []), item] } })), [update]);
  const removeInventoryItem = useCallback((gameSlug: string, itemId: string) => update((current) => ({ ...current, inventory: { ...current.inventory, [gameSlug]: (current.inventory[gameSlug] || []).filter((item) => item.id !== itemId) } })), [update]);

<<<<<<< HEAD
  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  return { catalog, loadState, retryLoad: loadCatalog, saveState, retrySave, addCategory, removeCategory, addGame, updateGame, removeGame, addInventoryItem, removeInventoryItem, resetCatalog };
}
=======
  return { catalog, loadState, fallbackSource, retryLoad: loadCatalog, saveState, retrySave, addCategory, removeCategory, addGame, updateGame, removeGame, addInventoryItem, removeInventoryItem, resetCatalog };
}
>>>>>>> a665515c5bf8e581e4c8c9ec5c4933af6cc5be33
