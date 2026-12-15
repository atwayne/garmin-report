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
import {
  AverageReferenceLine,
  HealthChartFrame,
  chartAxisProps,
  chartDateLabel,
  chartSeriesAverage,
  tooltipStyle,
  useChartTheme,
} from "@/components/health/charts/healthChartShared";

type SleepChartProps = {
  rows: DailySleep[];
  loading?: boolean;
};

/** Total sleep duration trend in hours */
export function HealthSleepChart({ rows, loading }: SleepChartProps) {
  const theme = useChartTheme();
  const axes = chartAxisProps(theme);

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

  // Mean sleep hours across nights with data in the selected range
  const averageHours = useMemo(
    () => chartSeriesAverage(data.map((d) => d.hours)),
    [data],
  );

  const empty = !loading && data.every((d) => d.hours == null);

  return (
    <HealthChartFrame
      titleId="health-sleep-title"
      title="Sleep duration"
      subtitle="Total sleep time per night"
      loading={loading}
      empty={empty}
      average={
        averageHours != null ? (
          <span className="health-chart__latest-value">
            {formatSleepHours(averageHours * 3600)}
          </span>
        ) : null
      }
      latest={
        <>
          <span className="health-chart__latest-value">
            {formatSleepHours(latest?.totalSleepS)}
          </span>
          {latest?.sleepScore != null ? (
            <span className="health-chart__latest-meta muted">
              score {latest.sleepScore}
            </span>
          ) : null}
        </>
      }
    >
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
          <CartesianGrid {...axes.grid} />
          <XAxis dataKey="label" {...axes.x} />
          <YAxis {...axes.y} width={36} unit=" h" domain={[0, "auto"]} />
          <Tooltip
            contentStyle={tooltipStyle(theme)}
            labelFormatter={chartDateLabel}
            formatter={(value) => [
              formatSleepHours(Number(value) * 3600),
              "Sleep",
            ]}
          />
          <AverageReferenceLine value={averageHours} theme={theme} />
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
    </HealthChartFrame>
  );
}
