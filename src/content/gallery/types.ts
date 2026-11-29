/**
 * Types and vocabularies for the Gallery — a curated list of software I think is
 * really good. Everything here is static: edit `index.ts`, drop a logo in
 * `logos/`, commit.
 *
 * Suites (e.g. ArtCraft) nest leaf apps under `apps`. The Gallery renders one
 * card per top-level entry; nested apps expand inside the suite card.
 */

// Categories. Add a new one here and it shows up as a filter automatically.
export const CATEGORIES = {
  utilities: 'Utilities',
  'developer-tools': 'Developer Tools',
  efficiency: 'Efficiency',
  creative: 'Creative',
  media: 'Media',
  communication: 'Communication',
  security: 'Security & Privacy',
  terminal: 'Terminal & Shell',
} as const;

export type CategoryId = keyof typeof CATEGORIES;

// Supported platforms. Add a new one here and to PLATFORM_ORDER below.
export const PLATFORMS = {
  macos: 'macOS',
  windows: 'Windows',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
  cli: 'CLI',
} as const;

export type PlatformId = keyof typeof PLATFORMS;

// What it costs to actually use the thing. `freemium` means the free tier is
// usable on its own but some features sit behind a subscription.
export const PRICING = {
  free: 'Free',
  freemium: 'Free tier',
  paid: 'Paid',
} as const;

export type PricingId = keyof typeof PRICING;

// Display order for platform chips, independent of how entries list them.
export const PLATFORM_ORDER: PlatformId[] = [
  'macos',
  'windows',
  'linux',
  'ios',
  'android',
  'web',
  'cli',
];

/** Shared fields for a recommendable piece of software. */
export interface SoftwareFields {
  /** Stable slug, unique across the catalog (including nested apps). */
  id: string;
  name: string;
  /** One-liner shown under the name. Prefer the project's own wording. */
  tagline: string;
  category: CategoryId;
  platforms: PlatformId[];
  /** Whether it is free to use. */
  pricing: PricingId;
  /** Official upstream — a GitHub repo whenever the project has one. */
  upstream: string;
  /** Homepage, when it differs from the upstream repo. */
  website?: string;
  /**
   * File name inside `src/content/gallery/logos/` (e.g. `vorssaint.svg`).
   * Omit it and the card falls back to a letter tile.
   */
  logo?: string;
}

/**
 * A leaf app inside a suite. Same facts as a top-level entry, but it cannot
 * nest further — keep the hierarchy one level deep.
 */
export type SoftwareApp = SoftwareFields;

/**
 * A top-level Gallery entry. Set `apps` for a suite that recommends sub-apps
 * (ArtCraft → PhotoCraft, FilmCraft, …).
 */
export interface Software extends SoftwareFields {
  apps?: SoftwareApp[];
}
