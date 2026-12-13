import { useCallback, useEffect, useRef, useState } from 'react';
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
  const updateCategory = useCallback((slug: string, patch: Partial<GameCategory> & { parentSlug?: string | null }) => {
    update((current) => {
      const existing = current.categories[slug];
      if (!existing) return current;
      const { parentSlug, ...categoryPatch } = patch;
      const categories = { ...current.categories, [slug]: { ...existing, ...categoryPatch } };
      const parentChanged = Object.prototype.hasOwnProperty.call(patch, 'parentSlug');
      if (parentChanged) {
        for (const [categorySlug, category] of Object.entries(categories)) {
          if (categorySlug === slug || !category.children?.includes(slug)) continue;
          categories[categorySlug] = { ...category, children: category.children.filter((child) => child !== slug) };
        }
        if (parentSlug && categories[parentSlug]) {
          const parent = categories[parentSlug];
          categories[parentSlug] = { ...parent, children: Array.from(new Set([...(parent.children || []), slug])) };
        }
      }
      const primaryCategories = parentChanged
        ? parentSlug
          ? current.primaryCategories.filter((item) => item !== slug)
          : Array.from(new Set([...current.primaryCategories, slug]))
        : current.primaryCategories;
      return { ...current, categories, primaryCategories };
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

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  return { catalog, loadState, retryLoad: loadCatalog, saveState, retrySave, addCategory, updateCategory, removeCategory, addGame, updateGame, removeGame, addInventoryItem, removeInventoryItem, resetCatalog };
}
