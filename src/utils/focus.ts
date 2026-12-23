/**
 * Clear focus before opening a MUI Modal/Drawer so Chrome does not block
 * aria-hidden on #root while a descendant (e.g. the menu IconButton) still
 * holds focus.
 */
export function blurActiveElement(): void {
  const el = document.activeElement;
  if (el instanceof HTMLElement && el !== document.body) {
    el.blur();
  }
}
