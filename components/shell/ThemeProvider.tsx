"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  DEFAULT_THEME,
  THEME_STORAGE_KEY,
  isThemeId,
  type ThemeId,
} from "@/lib/themes";

/** Theme colors read from CSS variables for Recharts (needs concrete strings) */
export type ChartTheme = {
  accent: string;
  accentSoft: string;
  text: string;
  textMuted: string;
  border: string;
  danger: string;
};

/** Fallback palette when CSS vars are unavailable (SSR / first paint) */
const FALLBACK_CHART_THEME: ChartTheme = {
  accent: "#0f6a56",
  accentSoft: "#d7efe7",
  text: "#1c2430",
  textMuted: "#5b6573",
  border: "#d2c9b8",
  danger: "#9b2c2c",
};

/** Read live theme tokens from the document root */
function readChartTheme(): ChartTheme {
  if (typeof window === "undefined") return FALLBACK_CHART_THEME;
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  return {
    accent: pick("--accent", FALLBACK_CHART_THEME.accent),
    accentSoft: pick("--accent-soft", FALLBACK_CHART_THEME.accentSoft),
    text: pick("--text", FALLBACK_CHART_THEME.text),
    textMuted: pick("--text-muted", FALLBACK_CHART_THEME.textMuted),
    border: pick("--border", FALLBACK_CHART_THEME.border),
    danger: pick("--danger", FALLBACK_CHART_THEME.danger),
  };
}

type ThemeContextValue = {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  /** Concrete CSS-var colors for Recharts; refreshed once per theme change */
  chartTheme: ChartTheme;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

/** Apply theme id to the document root for CSS variable switching */
function applyThemeToDocument(theme: ThemeId) {
  document.documentElement.setAttribute("data-theme", theme);
}

type ThemeProviderProps = {
  children: ReactNode;
};

/**
 * Provides theme state, persists to localStorage, and syncs data-theme on <html>.
 * Also resolves chart colors once per theme change so health charts share one observer.
 */
export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setThemeState] = useState<ThemeId>(DEFAULT_THEME);
  const [chartTheme, setChartTheme] = useState<ChartTheme>(FALLBACK_CHART_THEME);

  // Hydrate from localStorage after mount (inline script already set data-theme)
  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    const next = stored && isThemeId(stored) ? stored : DEFAULT_THEME;
    setThemeState(next);
    applyThemeToDocument(next);
  }, []);

  // Re-read CSS vars after data-theme changes (paint must settle first)
  useEffect(() => {
    // rAF ensures computed styles reflect the new data-theme attribute
    const frame = window.requestAnimationFrame(() => {
      setChartTheme(readChartTheme());
    });
    return () => window.cancelAnimationFrame(frame);
  }, [theme]);

  const setTheme = useCallback((next: ThemeId) => {
    setThemeState(next);
    applyThemeToDocument(next);
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  }, []);

  const value = useMemo(
    () => ({ theme, setTheme, chartTheme }),
    [theme, setTheme, chartTheme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

/** Hook for reading/updating the active theme */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used within ThemeProvider");
  }
  return ctx;
}

/** Chart colors from ThemeProvider (one resolution per theme change) */
export function useChartTheme(): ChartTheme {
  return useTheme().chartTheme;
}
