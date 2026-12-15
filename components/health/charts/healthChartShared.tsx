"use client";

import type { CSSProperties, ReactNode } from "react";
import { ReferenceLine } from "recharts";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { useChartTheme, type ChartTheme } from "@/components/shell/ThemeProvider";

/** Re-export so chart files keep a single import path */
export type { ChartTheme };
export { useChartTheme };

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

/** Common X/Y axis styling derived from the active chart theme */
export function chartAxisProps(theme: ChartTheme) {
  return {
    x: {
      tick: { fill: theme.textMuted, fontSize: 11 },
      tickLine: false as const,
      axisLine: { stroke: theme.border },
      minTickGap: 28,
    },
    y: {
      tick: { fill: theme.textMuted, fontSize: 11 },
      tickLine: false as const,
      axisLine: false as const,
    },
    grid: {
      stroke: theme.border,
      strokeDasharray: "3 3",
      vertical: false as const,
    },
  };
}

/** Tooltip chrome matching elevated surfaces in the active theme */
export function tooltipStyle(theme: ChartTheme): CSSProperties {
  return {
    background: "var(--bg-elevated)",
    border: `1px solid ${theme.border}`,
    borderRadius: 8,
    color: theme.text,
  };
}

/** Legend wrapper style shared across multi-series health charts */
export function legendStyle(theme: ChartTheme): CSSProperties {
  return { fontSize: 12, color: theme.textMuted };
}

/** Format tooltip labels from a payload that carries a calendar `date` */
export function chartDateLabel(
  _label: unknown,
  payload: readonly { payload?: { date?: string } }[] | undefined,
): string {
  return payload?.[0]?.payload?.date ?? "";
}

/** Mean of finite numeric series values; null when nothing is plottable */
export function chartSeriesAverage(
  values: ReadonlyArray<number | null | undefined>,
): number | null {
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (value == null || Number.isNaN(value)) continue;
    sum += value;
    count += 1;
  }
  return count > 0 ? sum / count : null;
}

/** Horizontal dotted average marker shared by sleep / rest HR / VO₂ charts */
export function AverageReferenceLine({
  value,
  theme,
}: {
  value: number | null;
  theme: ChartTheme;
}) {
  if (value == null) return null;
  return (
    <ReferenceLine
      y={value}
      stroke={theme.textMuted}
      strokeWidth={1.5}
      strokeDasharray="4 4"
      ifOverflow="extendDomain"
      label={{
        value: "Avg",
        position: "insideTopRight",
        fill: theme.textMuted,
        fontSize: 11,
      }}
    />
  );
}

type HealthChartFrameProps = {
  /** Accessible heading id for aria-labelledby */
  titleId: string;
  title: string;
  subtitle: string;
  /** Optional range average shown before Latest */
  average?: ReactNode;
  /** Formatted latest reading (and optional meta siblings) */
  latest: ReactNode;
  loading?: boolean;
  empty: boolean;
  /** Series-specific Recharts plot; rendered only when data is ready */
  children: ReactNode;
};

/**
 * Shared shell for health metric charts: header, latest value, status, plot slot.
 */
export function HealthChartFrame({
  titleId,
  title,
  subtitle,
  average,
  latest,
  loading,
  empty,
  children,
}: HealthChartFrameProps) {
  return (
    <section className="health-chart" aria-labelledby={titleId}>
      <header className="health-chart__header">
        <div>
          <h3 id={titleId} className="health-chart__title">
            {title}
          </h3>
          <p className="health-chart__subtitle muted">{subtitle}</p>
        </div>
        <div className="health-chart__stats">
          {average != null ? (
            <p className="health-chart__latest">
              <span className="health-chart__latest-label">Average</span>
              {average}
            </p>
          ) : null}
          <p className="health-chart__latest">
            <span className="health-chart__latest-label">Latest</span>
            {latest}
          </p>
        </div>
      </header>

      <ChartStatus loading={loading} empty={empty} />

      {!loading && !empty ? (
        <div className="health-chart__plot">{children}</div>
      ) : null}
    </section>
  );
}
