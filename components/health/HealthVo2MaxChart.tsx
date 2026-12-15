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
import type { DailyVo2Max } from "@/lib/health";
import { formatShortDate, formatVo2Max } from "@/lib/format";
import { ChartStatus, useChartTheme } from "@/components/health/healthChartShared";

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
