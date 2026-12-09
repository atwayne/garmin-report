"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type {
  DailyBodyBattery,
  DailyHrv,
  DailyRestingHr,
  DailySleep,
  DailyVo2Max,
} from "@/lib/health";
import {
  formatBodyBattery,
  formatHr,
  formatHrvMs,
  formatShortDate,
  formatSleepHours,
  formatVo2Max,
} from "@/lib/format";

/** Theme colors read from CSS variables for Recharts (needs concrete strings) */
type ChartTheme = {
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
function useChartTheme(): ChartTheme {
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
function ChartStatus({
  loading,
  empty,
}: {
  loading?: boolean;
  empty: boolean;
}) {
  if (loading) {
    return <p className="muted health-chart__status">Loading…</p>;
  }
  if (empty) {
    return (
      <p className="muted health-chart__status">No data in this range.</p>
    );
  }
  return null;
}

type HrvChartProps = {
  rows: DailyHrv[];
  loading?: boolean;
};

/** Overnight HRV trend with weekly average and balanced range band */
export function HealthHrvChart({ rows, loading }: HrvChartProps) {
  const theme = useChartTheme();

  // Map rows; balancedBand is a [low, high] tuple for Recharts ranged Area
  const data = useMemo(
    () =>
      rows.map((row) => ({
        date: row.calendarDate,
        label: formatShortDate(row.calendarDate),
        lastNightAvg: row.lastNightAvg,
        weeklyAvg: row.weeklyAvg,
        status: row.status,
        balancedLow: row.balancedLow,
        balancedUpper: row.balancedUpper,
        balancedBand:
          row.balancedLow != null && row.balancedUpper != null
            ? ([row.balancedLow, row.balancedUpper] as [number, number])
            : null,
      })),
    [rows],
  );

  const latest = useMemo(() => {
    for (let i = data.length - 1; i >= 0; i -= 1) {
      if (data[i].lastNightAvg != null) return data[i];
    }
    return null;
  }, [data]);

  const empty = !loading && data.every((d) => d.lastNightAvg == null);

  return (
    <section className="health-chart" aria-labelledby="health-hrv-title">
      <header className="health-chart__header">
        <div>
          <h3 id="health-hrv-title" className="health-chart__title">
            HRV
          </h3>
          <p className="health-chart__subtitle muted">
            Last-night average with weekly trend and balanced band
          </p>
        </div>
        <p className="health-chart__latest">
          <span className="health-chart__latest-label">Latest</span>
          <span className="health-chart__latest-value">
            {formatHrvMs(latest?.lastNightAvg)}
          </span>
          {latest?.status ? (
            <span className="health-chart__latest-meta muted">
              {latest.status.toLowerCase()}
              {latest.balancedLow != null && latest.balancedUpper != null
                ? ` · band ${Math.round(latest.balancedLow)}–${Math.round(latest.balancedUpper)}`
                : ""}
            </span>
          ) : null}
        </p>
      </header>

      <ChartStatus loading={loading} empty={empty} />

      {!loading && !empty ? (
        <div className="health-chart__plot">
          <ResponsiveContainer width="100%" height={240}>
            <ComposedChart
              data={data}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                stroke={theme.border}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: theme.border }}
                minTickGap={28}
              />
              <YAxis
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={40}
                unit=" ms"
              />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-elevated)",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 8,
                  color: theme.text,
                }}
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as
                    | { date?: string }
                    | undefined;
                  return point?.date ?? "";
                }}
                formatter={(value, name) => {
                  // Ranged band tooltip shows upper/lower bounds
                  if (name === "balancedBand" && Array.isArray(value)) {
                    const [low, high] = value as [number, number];
                    return [
                      `${Math.round(low)}–${Math.round(high)} ms`,
                      "Balanced band",
                    ];
                  }
                  const label =
                    name === "lastNightAvg" ? "Last night" : "Weekly avg";
                  return [formatHrvMs(Number(value)), label];
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: 12, color: theme.textMuted }}
                formatter={(value) => {
                  if (value === "balancedBand") return "Balanced band";
                  if (value === "lastNightAvg") return "Last night";
                  return "Weekly avg";
                }}
              />
              {/* Light filled band drawn first so HRV lines sit above it */}
              <Area
                type="monotone"
                dataKey="balancedBand"
                name="balancedBand"
                stroke={theme.accent}
                strokeOpacity={0.35}
                strokeWidth={1}
                fill={theme.accentSoft}
                fillOpacity={0.9}
                connectNulls
                dot={false}
                activeDot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="weeklyAvg"
                name="weeklyAvg"
                stroke={theme.textMuted}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="lastNightAvg"
                name="lastNightAvg"
                stroke={theme.accent}
                strokeWidth={2}
                dot={{ r: 2.5, fill: theme.accent }}
                activeDot={{ r: 4 }}
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </section>
  );
}

type SleepChartProps = {
  rows: DailySleep[];
  loading?: boolean;
};

/** Total sleep duration trend in hours */
export function HealthSleepChart({ rows, loading }: SleepChartProps) {
  const theme = useChartTheme();

  const data = useMemo(
    () =>
      rows.map((row) => ({
        date: row.calendarDate,
        label: formatShortDate(row.calendarDate),
        hours:
          row.totalSleepS != null && row.totalSleepS >= 0
            ? Number((row.totalSleepS / 3600).toFixed(2))
            : null,
        sleepScore: row.sleepScore,
        totalSleepS: row.totalSleepS,
      })),
    [rows],
  );

  const latest = useMemo(() => {
    for (let i = data.length - 1; i >= 0; i -= 1) {
      if (data[i].hours != null) return data[i];
    }
    return null;
  }, [data]);

  const empty = !loading && data.every((d) => d.hours == null);

  return (
    <section className="health-chart" aria-labelledby="health-sleep-title">
      <header className="health-chart__header">
        <div>
          <h3 id="health-sleep-title" className="health-chart__title">
            Sleep duration
          </h3>
          <p className="health-chart__subtitle muted">
            Total sleep time per night
          </p>
        </div>
        <p className="health-chart__latest">
          <span className="health-chart__latest-label">Latest</span>
          <span className="health-chart__latest-value">
            {formatSleepHours(latest?.totalSleepS)}
          </span>
          {latest?.sleepScore != null ? (
            <span className="health-chart__latest-meta muted">
              score {latest.sleepScore}
            </span>
          ) : null}
        </p>
      </header>

      <ChartStatus loading={loading} empty={empty} />

      {!loading && !empty ? (
        <div className="health-chart__plot">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart
              data={data}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="sleepFill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={theme.accent}
                    stopOpacity={0.35}
                  />
                  <stop
                    offset="100%"
                    stopColor={theme.accent}
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke={theme.border}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: theme.border }}
                minTickGap={28}
              />
              <YAxis
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={36}
                unit=" h"
                domain={[0, "auto"]}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-elevated)",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 8,
                  color: theme.text,
                }}
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as
                    | { date?: string }
                    | undefined;
                  return point?.date ?? "";
                }}
                formatter={(value) => [
                  formatSleepHours(Number(value) * 3600),
                  "Sleep",
                ]}
              />
              <Area
                type="monotone"
                dataKey="hours"
                name="Sleep"
                stroke={theme.accent}
                strokeWidth={2}
                fill="url(#sleepFill)"
                connectNulls
                dot={{ r: 2, fill: theme.accent }}
                activeDot={{ r: 4 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </section>
  );
}

type BodyBatteryChartProps = {
  rows: DailyBodyBattery[];
  loading?: boolean;
};

/** Body battery charged vs drained dual-line chart */
export function HealthBodyBatteryChart({
  rows,
  loading,
}: BodyBatteryChartProps) {
  const theme = useChartTheme();

  const data = useMemo(
    () =>
      rows.map((row) => ({
        date: row.calendarDate,
        label: formatShortDate(row.calendarDate),
        charged: row.charged,
        drained: row.drained,
      })),
    [rows],
  );

  const latest = useMemo(() => {
    for (let i = data.length - 1; i >= 0; i -= 1) {
      if (data[i].charged != null || data[i].drained != null) return data[i];
    }
    return null;
  }, [data]);

  const empty =
    !loading &&
    data.every((d) => d.charged == null && d.drained == null);

  return (
    <section
      className="health-chart"
      aria-labelledby="health-body-battery-title"
    >
      <header className="health-chart__header">
        <div>
          <h3 id="health-body-battery-title" className="health-chart__title">
            Body Battery
          </h3>
          <p className="health-chart__subtitle muted">
            Daily charge recovered vs drain
          </p>
        </div>
        <p className="health-chart__latest">
          <span className="health-chart__latest-label">Latest</span>
          <span className="health-chart__latest-value">
            +{formatBodyBattery(latest?.charged)} / −
            {formatBodyBattery(latest?.drained)}
          </span>
        </p>
      </header>

      <ChartStatus loading={loading} empty={empty} />

      {!loading && !empty ? (
        <div className="health-chart__plot">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart
              data={data}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                stroke={theme.border}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: theme.border }}
                minTickGap={28}
              />
              <YAxis
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={32}
                domain={[0, 100]}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-elevated)",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 8,
                  color: theme.text,
                }}
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as
                    | { date?: string }
                    | undefined;
                  return point?.date ?? "";
                }}
                formatter={(value, name) => [
                  formatBodyBattery(Number(value)),
                  name === "charged" ? "Charged" : "Drained",
                ]}
              />
              <Legend
                wrapperStyle={{ fontSize: 12, color: theme.textMuted }}
                formatter={(value) =>
                  value === "charged" ? "Charged" : "Drained"
                }
              />
              <Line
                type="monotone"
                dataKey="charged"
                name="charged"
                stroke={theme.accent}
                strokeWidth={2}
                dot={{ r: 2, fill: theme.accent }}
                activeDot={{ r: 4 }}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="drained"
                name="drained"
                stroke={theme.danger}
                strokeWidth={2}
                dot={{ r: 2, fill: theme.danger }}
                activeDot={{ r: 4 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </section>
  );
}

type RestingHrChartProps = {
  rows: DailyRestingHr[];
  loading?: boolean;
};

/** Daily resting heart rate with 7-day average reference */
export function HealthRestingHrChart({ rows, loading }: RestingHrChartProps) {
  const theme = useChartTheme();

  const data = useMemo(
    () =>
      rows.map((row) => ({
        date: row.calendarDate,
        label: formatShortDate(row.calendarDate),
        restingHr: row.restingHr,
        weeklyAvg: row.lastSevenDaysAvgRestingHr,
      })),
    [rows],
  );

  const latest = useMemo(() => {
    for (let i = data.length - 1; i >= 0; i -= 1) {
      if (data[i].restingHr != null) return data[i];
    }
    return null;
  }, [data]);

  // Empty when every day lacks a resting HR value (missing days stay null-safe)
  const empty = !loading && data.every((d) => d.restingHr == null);

  return (
    <section className="health-chart" aria-labelledby="health-resting-hr-title">
      <header className="health-chart__header">
        <div>
          <h3 id="health-resting-hr-title" className="health-chart__title">
            Resting heart rate
          </h3>
          <p className="health-chart__subtitle muted">
            Daily resting HR with 7-day average
          </p>
        </div>
        <p className="health-chart__latest">
          <span className="health-chart__latest-label">Latest</span>
          <span className="health-chart__latest-value">
            {formatHr(latest?.restingHr)}
          </span>
          {latest?.weeklyAvg != null ? (
            <span className="health-chart__latest-meta muted">
              7-day avg {formatHr(latest.weeklyAvg)}
            </span>
          ) : null}
        </p>
      </header>

      <ChartStatus loading={loading} empty={empty} />

      {!loading && !empty ? (
        <div className="health-chart__plot">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart
              data={data}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                stroke={theme.border}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: theme.border }}
                minTickGap={28}
              />
              <YAxis
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={44}
                unit=" bpm"
              />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-elevated)",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 8,
                  color: theme.text,
                }}
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as
                    | { date?: string }
                    | undefined;
                  return point?.date ?? "";
                }}
                formatter={(value, name) => {
                  const label =
                    name === "restingHr" ? "Resting HR" : "7-day avg";
                  return [formatHr(Number(value)), label];
                }}
              />
              <Legend
                wrapperStyle={{ fontSize: 12, color: theme.textMuted }}
                formatter={(value) =>
                  value === "restingHr" ? "Resting HR" : "7-day avg"
                }
              />
              <Line
                type="monotone"
                dataKey="weeklyAvg"
                name="weeklyAvg"
                stroke={theme.textMuted}
                strokeWidth={1.5}
                strokeDasharray="5 4"
                dot={false}
                connectNulls
              />
              <Line
                type="monotone"
                dataKey="restingHr"
                name="restingHr"
                stroke={theme.accent}
                strokeWidth={2}
                dot={{ r: 2.5, fill: theme.accent }}
                activeDot={{ r: 4 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </section>
  );
}

type Vo2MaxChartProps = {
  rows: DailyVo2Max[];
  loading?: boolean;
};

/** Running VO₂ max trend from daily_vo2_max */
export function HealthVo2MaxChart({ rows, loading }: Vo2MaxChartProps) {
  const theme = useChartTheme();

  const data = useMemo(
    () =>
      rows.map((row) => ({
        date: row.calendarDate,
        label: formatShortDate(row.calendarDate),
        vo2Max: row.vo2Max,
        fitnessAge: row.fitnessAge,
      })),
    [rows],
  );

  const latest = useMemo(() => {
    for (let i = data.length - 1; i >= 0; i -= 1) {
      if (data[i].vo2Max != null) return data[i];
    }
    return null;
  }, [data]);

  // Empty when every day lacks a VO₂ max reading
  const empty = !loading && data.every((d) => d.vo2Max == null);

  return (
    <section className="health-chart" aria-labelledby="health-vo2-max-title">
      <header className="health-chart__header">
        <div>
          <h3 id="health-vo2-max-title" className="health-chart__title">
            VO₂ max
          </h3>
          <p className="health-chart__subtitle muted">
            Running VO₂ max over time
          </p>
        </div>
        <p className="health-chart__latest">
          <span className="health-chart__latest-label">Latest</span>
          <span className="health-chart__latest-value">
            {formatVo2Max(latest?.vo2Max)}
          </span>
          {latest?.fitnessAge != null ? (
            <span className="health-chart__latest-meta muted">
              fitness age {Math.round(latest.fitnessAge)}
            </span>
          ) : null}
        </p>
      </header>

      <ChartStatus loading={loading} empty={empty} />

      {!loading && !empty ? (
        <div className="health-chart__plot">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart
              data={data}
              margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
            >
              <defs>
                <linearGradient id="vo2Fill" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={theme.accent}
                    stopOpacity={0.35}
                  />
                  <stop
                    offset="100%"
                    stopColor={theme.accent}
                    stopOpacity={0.02}
                  />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke={theme.border}
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: theme.border }}
                minTickGap={28}
              />
              <YAxis
                tick={{ fill: theme.textMuted, fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={36}
                domain={["dataMin - 1", "dataMax + 1"]}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--bg-elevated)",
                  border: `1px solid ${theme.border}`,
                  borderRadius: 8,
                  color: theme.text,
                }}
                labelFormatter={(_, payload) => {
                  const point = payload?.[0]?.payload as
                    | { date?: string }
                    | undefined;
                  return point?.date ?? "";
                }}
                formatter={(value) => [formatVo2Max(Number(value)), "VO₂ max"]}
              />
              <Area
                type="monotone"
                dataKey="vo2Max"
                name="VO₂ max"
                stroke={theme.accent}
                strokeWidth={2}
                fill="url(#vo2Fill)"
                connectNulls
                dot={{ r: 2, fill: theme.accent }}
                activeDot={{ r: 4 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : null}
    </section>
  );
}
