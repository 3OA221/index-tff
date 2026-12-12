import { LANG_STORAGE_KEY, LANGS, type Lang } from '../i18n/ui';

function isLang(value: string | undefined): value is Lang {
  return (LANGS as readonly string[]).includes(value ?? '');
}

/**
 * The language switch remembers the choice (used by the root page redirect). Delegated, so it keeps
 * working after the ClientRouter swaps the page. The app keeps the links' hash on the current view.
 */
document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest<HTMLAnchorElement>('[data-lang-link]');
  if (!link || !isLang(link.dataset.langLink)) return;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, link.dataset.langLink);
  } catch {
    // Storage unavailable (private mode, blocked): the link still works.
  }
});
