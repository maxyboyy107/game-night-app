import {
  createSeedCatalog,
  normalizeCatalog,
  type CatalogState,
} from "../data/catalog";

const STORAGE_KEY = "game-night-catalog-v1";

export function readStoredCatalog(): CatalogState {
  const seed = createSeedCatalog();
  try {
    const serialized = window.localStorage.getItem(STORAGE_KEY);
    if (!serialized) return seed;
    return normalizeCatalog(JSON.parse(serialized) as CatalogState);
  } catch (error) {
    console.error(
      "Saved catalog could not be read; using the built-in catalog.",
      error,
    );
    return seed;
  }
}

export function writeStoredCatalog(catalog: CatalogState): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(normalizeCatalog(catalog)),
    );
  } catch (error) {
    throw new Error("Catalog could not be saved in this browser.", {
      cause: error,
    });
  }
}
