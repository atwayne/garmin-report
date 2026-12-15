"use client";

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailySleep } from "@/lib/health";
import { formatShortDate, formatSleepHours } from "@/lib/format";
import { ChartStatus, useChartTheme } from "@/components/health/healthChartShared";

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
