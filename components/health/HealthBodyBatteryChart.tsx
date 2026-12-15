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
import type { DailyBodyBattery } from "@/lib/health";
import { formatBodyBattery, formatShortDate } from "@/lib/format";
import { ChartStatus, useChartTheme } from "@/components/health/healthChartShared";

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
    !loading && data.every((d) => d.charged == null && d.drained == null);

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
