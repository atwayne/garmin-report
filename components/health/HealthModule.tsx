"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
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
    import("@/components/health/HealthHrvChart").then(
      (mod) => mod.HealthHrvChart,
    ),
  { loading: chartLoading },
);
const HealthSleepChart = dynamic(
  () =>
    import("@/components/health/HealthSleepChart").then(
      (mod) => mod.HealthSleepChart,
    ),
  { loading: chartLoading },
);
const HealthBodyBatteryChart = dynamic(
  () =>
    import("@/components/health/HealthBodyBatteryChart").then(
      (mod) => mod.HealthBodyBatteryChart,
    ),
  { loading: chartLoading },
);
const HealthRestingHrChart = dynamic(
  () =>
    import("@/components/health/HealthRestingHrChart").then(
      (mod) => mod.HealthRestingHrChart,
    ),
  { loading: chartLoading },
);
const HealthVo2MaxChart = dynamic(
  () =>
    import("@/components/health/HealthVo2MaxChart").then(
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
  const [hrv, setHrv] = useState<DailyHrv[]>([]);
  const [sleep, setSleep] = useState<DailySleep[]>([]);
  const [bodyBattery, setBodyBattery] = useState<DailyBodyBattery[]>([]);
  const [restingHr, setRestingHr] = useState<DailyRestingHr[]>([]);
  const [vo2Max, setVo2Max] = useState<DailyVo2Max[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Range key last applied to local state (skip refetch when still valid) */
  const loadedRangeRef = useRef<string | null>(null);

  // Sync private Health keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, { from, to });
  }, [active, from, to, router]);

  /** Stable key for the current Health date range */
  const healthRangeKey = useMemo(() => `${from}|${to}`, [from, to]);

  const loadHealth = useCallback(
    async (rangeFrom: string, rangeTo: string, rangeKey: string) => {
      // Caller only invokes when the range is new; show loading for that fetch
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ from: rangeFrom, to: rangeTo });
        const response = await fetch(`/api/health?${params.toString()}`);
        const data = (await response.json()) as HealthResponse;

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load health metrics");
        }

        setHrv(data.hrv);
        setSleep(data.sleep);
        setBodyBattery(data.bodyBattery);
        setRestingHr(data.restingHr ?? []);
        setVo2Max(data.vo2Max ?? []);
        loadedRangeRef.current = rangeKey;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to load health metrics";
        setError(message);
        setHrv([]);
        setSleep([]);
        setBodyBattery([]);
        setRestingHr([]);
        setVo2Max([]);
        loadedRangeRef.current = null;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Fetch only while visible; debounce range edits; keep UI when data is valid
  useEffect(() => {
    if (!active) return;
    if (loadedRangeRef.current === healthRangeKey) return;

    const timer = window.setTimeout(() => {
      void loadHealth(from, to, healthRangeKey);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [active, from, to, healthRangeKey, loadHealth]);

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
