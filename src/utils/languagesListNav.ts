/** Session keys for restoring the Languages list after a word detail visit. */
export const LANGUAGES_HIGHLIGHT_WORD_KEY = 'languages_highlight_word_v1';

export function rememberLanguagesHighlight(wordId: string): void {
  try {
    sessionStorage.setItem(LANGUAGES_HIGHLIGHT_WORD_KEY, wordId);
  } catch {
    /* ignore */
  }
}

export function takeLanguagesHighlight(): string | null {
  try {
    const id = sessionStorage.getItem(LANGUAGES_HIGHLIGHT_WORD_KEY);
    if (id) sessionStorage.removeItem(LANGUAGES_HIGHLIGHT_WORD_KEY);
    return id;
  } catch {
    return null;
  }
}
