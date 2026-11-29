export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

export const THEME_KEY = "pp-theme";

/**
 * Inline script run before paint. It uses a saved manual choice first and the
 * operating-system preference otherwise, so the first render has no theme flash.
 */
export const themeBootScript = `(function(){try{var k='${THEME_KEY}',t=localStorage.getItem(k);if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.classList.toggle('dark',t==='dark');document.documentElement.dataset.theme=t;if(sessionStorage.getItem('pp-intro-seen')==='1')document.documentElement.setAttribute('data-intro-seen','')}catch(e){}})();`;

export function getSystemTheme(): Theme {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function getStoredTheme(): Theme | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

export function applyTheme(theme: Theme, persist = true) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;
  if (persist) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable */
    }
  }
}

export function clearThemePreference() {
  try {
    localStorage.removeItem(THEME_KEY);
  } catch {
    /* storage unavailable */
  }
  applyTheme(getSystemTheme(), false);
}

export function currentTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ||
    document.documentElement.classList.contains("dark")
    ? "dark"
    : "light";
}
