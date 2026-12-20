/**
 * Mobile/Safari-safe scroll helpers.
 * Avoids fighting `scroll-behavior: smooth` and the browser's back-forward scroll restore.
 */

export function takeManualScrollRestoration(): void {
  try {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  } catch {
    /* ignore */
  }
}

/** Instant jump; temporarily force `scroll-behavior: auto` so Safari doesn't animate. */
export function scrollWindowTo(y: number): void {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo(0, y);
  // Double-rAF: wait for layout after route/outlet paint (iOS Safari).
  requestAnimationFrame(() => {
    window.scrollTo(0, y);
    requestAnimationFrame(() => {
      window.scrollTo(0, y);
      root.style.scrollBehavior = previous;
    });
  });
}

export function scrollElementIntoViewInstant(
  el: HTMLElement,
  block: ScrollLogicalPosition = 'nearest',
): void {
  const root = document.documentElement;
  const previous = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  el.scrollIntoView({ block, inline: 'nearest', behavior: 'auto' });
  requestAnimationFrame(() => {
    el.scrollIntoView({ block, inline: 'nearest', behavior: 'auto' });
    root.style.scrollBehavior = previous;
  });
}
