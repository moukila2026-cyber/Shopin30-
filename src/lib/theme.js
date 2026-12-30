// Thème clair/sombre de la boutique. La clé de stockage est aussi lue par le
// petit script inline de index.html (anti-flash au chargement) : garder les
// deux synchronisés.
export const THEME_STORAGE_KEY = 'perokado-theme';

export function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    /* stockage indisponible (navigation privée) : thème clair par défaut */
  }
  return 'light';
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  const dark = theme === 'dark';
  document.documentElement.classList.toggle('theme-dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, dark ? 'dark' : 'light');
  } catch {
    /* le thème reste actif pour la session même sans stockage */
  }
}
