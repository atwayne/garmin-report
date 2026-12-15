"use client";

import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DailyHrv } from "@/lib/health";
import { formatHrvMs, formatShortDate } from "@/lib/format";
import {
  HealthChartFrame,
  chartAxisProps,
  chartDateLabel,
  legendStyle,
  tooltipStyle,
  useChartTheme,
} from "@/components/health/charts/healthChartShared";

type HrvChartProps = {
  rows: DailyHrv[];
  loading?: boolean;
};

/** Overnight HRV trend with weekly average and balanced range band */
export function HealthHrvChart({ rows, loading }: HrvChartProps) {
  const theme = useChartTheme();
  const axes = chartAxisProps(theme);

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
    <HealthChartFrame
      titleId="health-hrv-title"
      title="HRV"
      subtitle="Last-night average with weekly trend and balanced band"
      loading={loading}
      empty={empty}
      latest={
        <>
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
        </>
      }
    >
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart
          data={data}
          margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid {...axes.grid} />
          <XAxis dataKey="label" {...axes.x} />
          <YAxis {...axes.y} width={40} unit=" ms" />
          <Tooltip
            contentStyle={tooltipStyle(theme)}
            labelFormatter={chartDateLabel}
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
            wrapperStyle={legendStyle(theme)}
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
    </HealthChartFrame>
  );
}
