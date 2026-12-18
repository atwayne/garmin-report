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
import {
  HealthChartFrame,
  chartAxisProps,
  chartDateLabel,
  legendStyle,
  tooltipStyle,
  useChartTheme,
} from "@/components/health/charts/healthChartShared";

type RestingHrChartProps = {
  rows: DailyRestingHr[];
  loading?: boolean;
};

/** Daily resting heart rate with 7-day average reference */
export function HealthRestingHrChart({ rows, loading }: RestingHrChartProps) {
  const theme = useChartTheme();
  const axes = chartAxisProps(theme);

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
    <HealthChartFrame
      titleId="health-resting-hr-title"
      title="Resting heart rate"
      subtitle="Daily resting HR with 7-day average"
      loading={loading}
      empty={empty}
      latest={
        <>
          <span className="health-chart__latest-value">
            {formatHr(latest?.restingHr)}
          </span>
          {latest?.weeklyAvg != null ? (
            <span className="health-chart__latest-meta muted">
              7-day avg {formatHr(latest.weeklyAvg)}
            </span>
          ) : null}
        </>
      }
    >
      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          data={data}
          margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid {...axes.grid} />
          <XAxis dataKey="label" {...axes.x} />
          {/* Start the axis at 30 bpm instead of 0; dip lower only if data goes below 30 */}
          <YAxis
            {...axes.y}
            width={44}
            unit=" bpm"
            domain={[(dataMin: number) => Math.min(30, Math.floor(dataMin)), "auto"]}
          />
          <Tooltip
            contentStyle={tooltipStyle(theme)}
            labelFormatter={chartDateLabel}
            formatter={(value, name) => {
              const label =
                name === "restingHr" ? "Resting HR" : "7-day avg";
              return [formatHr(Number(value)), label];
            }}
          />
          <Legend
            wrapperStyle={legendStyle(theme)}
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
    </HealthChartFrame>
  );
}
