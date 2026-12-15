"use client";

import { useMemo } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyRestingHr } from "@/lib/health";
import { formatHr, formatShortDate } from "@/lib/format";
import { ChartStatus, useChartTheme } from "@/components/health/healthChartShared";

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
