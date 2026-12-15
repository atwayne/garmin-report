"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
import { useApiResource } from "@/lib/clientApi";
import type { HealthModuleId } from "@/lib/homeModule";
import type {
  DailyBodyBattery,
  DailyHrv,
  DailyRestingHr,
  DailySleep,
  DailyVo2Max,
} from "@/lib/health";
import { mergeHomeSearchParams } from "@/lib/homeUrl";

/** Chart loading placeholder while recharts chunks download */
const chartLoading = () => <p className="muted">Loading chart…</p>;

/** Dynamic health chart panels — recharts stays out of the initial home bundle */
const HealthHrvChart = dynamic(
  () =>
    import("@/components/health/charts/HealthHrvChart").then(
      (mod) => mod.HealthHrvChart,
    ),
  { loading: chartLoading },
);
const HealthSleepChart = dynamic(
  () =>
    import("@/components/health/charts/HealthSleepChart").then(
      (mod) => mod.HealthSleepChart,
    ),
  { loading: chartLoading },
);
const HealthBodyBatteryChart = dynamic(
  () =>
    import("@/components/health/charts/HealthBodyBatteryChart").then(
      (mod) => mod.HealthBodyBatteryChart,
    ),
  { loading: chartLoading },
);
const HealthRestingHrChart = dynamic(
  () =>
    import("@/components/health/charts/HealthRestingHrChart").then(
      (mod) => mod.HealthRestingHrChart,
    ),
  { loading: chartLoading },
);
const HealthVo2MaxChart = dynamic(
  () =>
    import("@/components/health/charts/HealthVo2MaxChart").then(
      (mod) => mod.HealthVo2MaxChart,
    ),
  { loading: chartLoading },
);

type HealthResponse = {
  from: string;
  to: string;
  hrv: DailyHrv[];
  sleep: DailySleep[];
  bodyBattery: DailyBodyBattery[];
  restingHr: DailyRestingHr[];
  vo2Max: DailyVo2Max[];
  error?: string;
};

type HealthModuleProps = {
  /** Which Health chart leaf is selected (HRV, Sleep, …) */
  metric: HealthModuleId;
  /** Whether any Health leaf is selected (gates private URL sync) */
  active: boolean;
  /** Seed values from the address bar on first mount */
  initialFrom: string;
  initialTo: string;
};

/** Render the single chart that matches the active Health leaf */
function HealthMetricChart({
  metric,
  hrv,
  sleep,
  bodyBattery,
  restingHr,
  vo2Max,
  loading,
}: {
  metric: HealthModuleId;
  hrv: DailyHrv[];
  sleep: DailySleep[];
  bodyBattery: DailyBodyBattery[];
  restingHr: DailyRestingHr[];
  vo2Max: DailyVo2Max[];
  loading: boolean;
}) {
  switch (metric) {
    case "hrv":
      return <HealthHrvChart rows={hrv} loading={loading} />;
    case "sleep":
      return <HealthSleepChart rows={sleep} loading={loading} />;
    case "body-battery":
      return <HealthBodyBatteryChart rows={bodyBattery} loading={loading} />;
    case "resting-hr":
      return <HealthRestingHrChart rows={restingHr} loading={loading} />;
    case "vo2-max":
      return <HealthVo2MaxChart rows={vo2Max} loading={loading} />;
  }
}

/**
 * One Health chart leaf at a time (issue #35).
 * Shared fetch + date range; metric comes from the active L2 nav leaf.
 */
export function HealthModule({
  metric,
  active,
  initialFrom,
  initialTo,
}: HealthModuleProps) {
  const router = useRouter();

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);

  // Sync private Health keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, { from, to });
  }, [active, from, to, router]);

  const healthUrl = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    return `/api/health?${params.toString()}`;
  }, [from, to]);

  // Debounced fetch with abort so rapid range edits do not apply stale rows
  const { data, loading, error } = useApiResource<HealthResponse>(
    healthUrl,
    [from, to],
    { enabled: active, cache: true, debounceMs: 250 },
  );

  const hrv = data?.hrv ?? [];
  const sleep = data?.sleep ?? [];
  const bodyBattery = data?.bodyBattery ?? [];
  const restingHr = data?.restingHr ?? [];
  const vo2Max = data?.vo2Max ?? [];

  return (
    <div className="health-module">
      <section className="panel home__toolbar">
        <DateRangeControls
          from={from}
          to={to}
          onChange={(range) => {
            setFrom(range.from);
            setTo(range.to);
          }}
        />
      </section>

      {error ? (
        <section className="panel">
          <p className="error">{error}</p>
        </section>
      ) : null}

      <section className="panel health-module__charts">
        <HealthMetricChart
          metric={metric}
          hrv={hrv}
          sleep={sleep}
          bodyBattery={bodyBattery}
          restingHr={restingHr}
          vo2Max={vo2Max}
          loading={loading}
        />
      </section>
    </div>
  );
}
