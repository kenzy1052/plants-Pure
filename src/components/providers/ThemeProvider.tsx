import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  applyTheme,
  clearThemePreference,
  currentTheme,
  getStoredTheme,
  getSystemTheme,
  type Theme,
} from "@/lib/theme";

type ThemeContextValue = {
  theme: Theme;
  preference: Theme | "system";
  setTheme: (theme: Theme) => void;
  useSystemTheme: () => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Server render has no access to the visitor's choice; the boot script already set the
  // <html> class before paint, so state starts neutral and syncs after hydration.
  const [theme, setThemeState] = useState<Theme>("light");
  const [preference, setPreference] = useState<Theme | "system">("system");

  useEffect(() => {
    setThemeState(currentTheme());
    setPreference(getStoredTheme() ?? "system");
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      if (!getStoredTheme()) {
        const next = getSystemTheme();
        applyTheme(next, false);
        setThemeState(next);
      }
    };
    media.addEventListener?.("change", onSystemChange);
    return () => media.removeEventListener?.("change", onSystemChange);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      preference,
      setTheme: (next) => {
        applyTheme(next);
        setThemeState(next);
        setPreference(next);
      },
      useSystemTheme: () => {
        const next = getSystemTheme();
        clearThemePreference();
        setThemeState(next);
        setPreference("system");
      },
      toggleTheme: () => {
        const next = theme === "dark" ? "light" : "dark";
        applyTheme(next);
        setThemeState(next);
        setPreference(next);
      },
    }),
    [preference, theme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used within a ThemeProvider");
  return value;
}
