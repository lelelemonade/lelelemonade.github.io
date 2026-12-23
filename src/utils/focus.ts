/**
 * Helpers for MUI Modal/Drawer focus so Chrome does not block aria-hidden
 * while a descendant still holds focus.
 */

/** Drop focus before opening a modal that will hide #root. */
export function blurActiveElement(): void {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el !== document.body) {
    el.blur();
  }
}

/**
 * Move focus to `target` before a modal is marked aria-hidden / unmounted.
 * Prefer the open trigger so keyboard users land back on the control that opened it.
 */
export function restoreFocus(target: HTMLElement | null | undefined): void {
  if (target) {
    target.focus({ preventScroll: true });
    return;
  }
  blurActiveElement();
}
