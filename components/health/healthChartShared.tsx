"use client";

import { useEffect, useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";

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
const FALLBACK_THEME: ChartTheme = {
  accent: "#0f6a56",
  accentSoft: "#d7efe7",
  text: "#1c2430",
  textMuted: "#5b6573",
  border: "#d2c9b8",
  danger: "#9b2c2c",
};

/** Read live theme tokens from the document root */
function readChartTheme(): ChartTheme {
  if (typeof window === "undefined") return FALLBACK_THEME;
  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) =>
    styles.getPropertyValue(name).trim() || fallback;
  return {
    accent: pick("--accent", FALLBACK_THEME.accent),
    accentSoft: pick("--accent-soft", FALLBACK_THEME.accentSoft),
    text: pick("--text", FALLBACK_THEME.text),
    textMuted: pick("--text-muted", FALLBACK_THEME.textMuted),
    border: pick("--border", FALLBACK_THEME.border),
    danger: pick("--danger", FALLBACK_THEME.danger),
  };
}

/** Subscribe to theme attribute changes so charts recolor with the switcher */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(FALLBACK_THEME);

  useEffect(() => {
    const update = () => setTheme(readChartTheme());
    update();

    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  return theme;
}

/** Shared empty / loading copy for a chart panel */
export function ChartStatus({
  loading,
  empty,
}: {
  loading?: boolean;
  empty: boolean;
}) {
  return (
    <AsyncStatus
      loading={loading}
      empty={empty}
      loadingText="Loading…"
      emptyText="No data in this range."
      className="health-chart__status"
    />
  );
}
