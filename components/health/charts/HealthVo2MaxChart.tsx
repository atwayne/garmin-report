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
import {
  AverageReferenceLine,
  HealthChartFrame,
  chartAxisProps,
  chartDateLabel,
  chartSeriesAverage,
  tooltipStyle,
  useChartTheme,
} from "@/components/health/charts/healthChartShared";

type Vo2MaxChartProps = {
  rows: DailyVo2Max[];
  loading?: boolean;
};

/** Running VO₂ max trend from daily_vo2_max */
export function HealthVo2MaxChart({ rows, loading }: Vo2MaxChartProps) {
  const theme = useChartTheme();
  const axes = chartAxisProps(theme);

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

  // Mean VO₂ max across days with readings in the selected range
  const averageVo2 = useMemo(
    () => chartSeriesAverage(data.map((d) => d.vo2Max)),
    [data],
  );

  // Empty when every day lacks a VO₂ max reading
  const empty = !loading && data.every((d) => d.vo2Max == null);

  return (
    <HealthChartFrame
      titleId="health-vo2-max-title"
      title="VO₂ max"
      subtitle="Running VO₂ max over time"
      loading={loading}
      empty={empty}
      average={
        averageVo2 != null ? (
          <span className="health-chart__latest-value">
            {formatVo2Max(averageVo2)}
          </span>
        ) : null
      }
      latest={
        <>
          <span className="health-chart__latest-value">
            {formatVo2Max(latest?.vo2Max)}
          </span>
          {latest?.fitnessAge != null ? (
            <span className="health-chart__latest-meta muted">
              fitness age {Math.round(latest.fitnessAge)}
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
          <CartesianGrid {...axes.grid} />
          <XAxis dataKey="label" {...axes.x} />
          <YAxis
            {...axes.y}
            width={36}
            domain={["dataMin - 1", "dataMax + 1"]}
          />
          <Tooltip
            contentStyle={tooltipStyle(theme)}
            labelFormatter={chartDateLabel}
            formatter={(value) => [formatVo2Max(Number(value)), "VO₂ max"]}
          />
          <AverageReferenceLine value={averageVo2} theme={theme} />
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
    </HealthChartFrame>
  );
}
