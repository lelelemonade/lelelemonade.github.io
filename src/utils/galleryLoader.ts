/**
 * Resolves the static Gallery catalog and its bundled logo assets.
 * Suites keep nested `apps`; search/filter match the parent or any child.
 */

import { gallery } from '../content/gallery';
import {
  CATEGORIES,
  CategoryId,
  PLATFORM_ORDER,
  PLATFORMS,
  PlatformId,
  Software,
  SoftwareApp,
  SoftwareFields,
} from '../content/gallery/types';

// Vite fingerprints and copies every file in logos/ at build time, so logos stay
// local to the repo instead of being fetched from a third party at runtime.
const logoModules = import.meta.glob('/src/content/gallery/logos/*.{svg,png,jpg,jpeg,webp}', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>;

const logoUrls: Record<string, string> = Object.fromEntries(
  Object.entries(logoModules).map(([path, url]) => [path.split('/').pop() as string, url])
);

export interface GallerySoftwareApp extends SoftwareApp {
  logoUrl?: string;
}

export interface GallerySoftware extends Software {
  /** Resolved, build-time URL of the logo — undefined when there is no file. */
  logoUrl?: string;
  apps?: GallerySoftwareApp[];
}

function orderPlatforms(platforms: PlatformId[]): PlatformId[] {
  return PLATFORM_ORDER.filter((platform) => platforms.includes(platform));
}

function resolveFields<T extends SoftwareFields>(item: T): T & { logoUrl?: string } {
  return {
    ...item,
    platforms: orderPlatforms(item.platforms),
    logoUrl: item.logo ? logoUrls[item.logo] : undefined,
  };
}

function resolveEntry(item: Software): GallerySoftware {
  const resolved = resolveFields(item);
  return {
    ...resolved,
    apps: item.apps
      ?.map((app) => resolveFields(app))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
  };
}

export function getGallery(): GallerySoftware[] {
  return gallery.map(resolveEntry).toSorted((a, b) => a.name.localeCompare(b.name));
}

/** Walk a suite (and plain entries) — parent first, then children. */
export function walkSoftware(item: GallerySoftware): GallerySoftwareApp[] {
  return item.apps ? [item, ...item.apps] : [item];
}

function matchesSearch(item: SoftwareFields, term: string): boolean {
  if (!term) return true;
  return item.name.toLowerCase().includes(term) || item.tagline.toLowerCase().includes(term);
}

function matchesCategory(item: SoftwareFields, selected: CategoryId[]): boolean {
  return selected.length === 0 || selected.includes(item.category);
}

function matchesPlatform(item: SoftwareFields, selected: PlatformId[]): boolean {
  return (
    selected.length === 0 || selected.some((platform) => item.platforms.includes(platform))
  );
}

/**
 * A top-level entry is kept when the suite itself or any nested app matches
 * the active filters. Returns which child ids matched (for auto-expand).
 */
export function entryMatchesFilters(
  item: GallerySoftware,
  opts: { searchTerm: string; categories: CategoryId[]; platforms: PlatformId[] }
): { matches: boolean; matchedAppIds: string[] } {
  const term = opts.searchTerm.toLowerCase().trim();
  const parentHit =
    matchesSearch(item, term) &&
    matchesCategory(item, opts.categories) &&
    matchesPlatform(item, opts.platforms);

  if (!item.apps?.length) {
    return { matches: parentHit, matchedAppIds: [] };
  }

  const matchedAppIds = item.apps
    .filter(
      (app) =>
        matchesSearch(app, term) &&
        matchesCategory(app, opts.categories) &&
        matchesPlatform(app, opts.platforms)
    )
    .map((app) => app.id);

  // When filters are idle, every entry matches.
  const filtersIdle =
    !term && opts.categories.length === 0 && opts.platforms.length === 0;

  return {
    matches: filtersIdle || parentHit || matchedAppIds.length > 0,
    matchedAppIds,
  };
}

/** Categories that actually have entries (including nested apps), with counts. */
export function getCategories(
  items: GallerySoftware[]
): { id: CategoryId; label: string; count: number }[] {
  const flat = items.flatMap(walkSoftware);
  return (Object.keys(CATEGORIES) as CategoryId[])
    .map((id) => ({
      id,
      label: CATEGORIES[id],
      count: flat.filter((item) => item.category === id).length,
    }))
    .filter((category) => category.count > 0);
}

/** Platforms that actually have entries (including nested apps), with counts. */
export function getPlatforms(
  items: GallerySoftware[]
): { id: PlatformId; label: string; count: number }[] {
  const flat = items.flatMap(walkSoftware);
  return PLATFORM_ORDER.map((id) => ({
    id,
    label: PLATFORMS[id],
    count: flat.filter((item) => item.platforms.includes(id)).length,
  })).filter((platform) => platform.count > 0);
}
