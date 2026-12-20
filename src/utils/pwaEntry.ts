/**
 * PWA entry helpers for HashRouter shells (languages.html / stickers.html).
 * Must run before React mounts — a deferred `load` hash rewrite paints Home first on iOS.
 */

/** True when the URL has no meaningful hash route yet. */
export function isBareHash(): boolean {
  const hash = window.location.hash;
  return hash === '' || hash === '#' || hash === '#/';
}

/**
 * Pin `#/route` with replaceState before the first paint so HashRouter
 * never mounts on `/` (Home) during cold launch.
 */
export function ensureEntryHash(routePath: string): void {
  if (!isBareHash()) return;
  const path = routePath.startsWith('/') ? routePath : `/${routePath}`;
  window.history.replaceState(
    null,
    '',
    `${window.location.pathname}${window.location.search}#${path}`,
  );
}
