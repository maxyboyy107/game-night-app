import {
  createSeedCatalog as createSeedCatalogBase,
  normalizeCatalog as normalizeCatalogBase,
  type CatalogState as BaseCatalogState,
  type InventoryItem,
} from '@workspace/catalog';
import type { Game } from './games';

export type CatalogState = Omit<BaseCatalogState, 'games'> & { games: Game[] };
export type { InventoryItem };

export function normalizeCatalog(value: unknown): CatalogState {
  const catalog = normalizeCatalogBase(value);
  return {
    ...catalog,
    games: catalog.games.map((game) => {
      const variationArticles = 'variationArticles' in game &&
        game.variationArticles &&
        typeof game.variationArticles === 'object'
        ? Object.fromEntries(
            Object.entries(game.variationArticles).filter(
              (entry): entry is [string, string] => typeof entry[1] === 'string',
            ),
          )
        : {};
      return { ...game, variationArticles };
    }),
  };
}

export function createSeedCatalog(): CatalogState {
  return normalizeCatalog(createSeedCatalogBase());
}

export function slugify(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `shelf-${Date.now()}`;
}

export function variationSlug(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
