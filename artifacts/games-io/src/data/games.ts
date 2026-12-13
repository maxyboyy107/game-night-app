import type {
  Game as CatalogGame,
  GameCategory as CatalogGameCategory,
  ScorekeeperMode as CatalogScorekeeperMode,
} from '@workspace/catalog';

export type GameCategory = CatalogGameCategory;
export type ScorekeeperMode = CatalogScorekeeperMode;
export type Game = CatalogGame & {
  variationArticles?: Record<string, string>;
};
