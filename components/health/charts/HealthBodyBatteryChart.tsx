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
import {
  HealthChartFrame,
  chartAxisProps,
  chartDateLabel,
  legendStyle,
  tooltipStyle,
  useChartTheme,
} from "@/components/health/charts/healthChartShared";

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
  const axes = chartAxisProps(theme);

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
    <HealthChartFrame
      titleId="health-body-battery-title"
      title="Body Battery"
      subtitle="Daily charge recovered vs drain"
      loading={loading}
      empty={empty}
      latest={
        <span className="health-chart__latest-value">
          +{formatBodyBattery(latest?.charged)} / −
          {formatBodyBattery(latest?.drained)}
        </span>
      }
    >
      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          data={data}
          margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
        >
          <CartesianGrid {...axes.grid} />
          <XAxis dataKey="label" {...axes.x} />
          <YAxis {...axes.y} width={32} domain={[0, 100]} />
          <Tooltip
            contentStyle={tooltipStyle(theme)}
            labelFormatter={chartDateLabel}
            formatter={(value, name) => [
              formatBodyBattery(Number(value)),
              name === "charged" ? "Charged" : "Drained",
            ]}
          />
          <Legend
            wrapperStyle={legendStyle(theme)}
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
    </HealthChartFrame>
  );
}
