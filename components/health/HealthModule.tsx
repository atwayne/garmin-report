"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DateRangeControls } from "@/components/workouts/DateRangeControls";
import {
  HealthBodyBatteryChart,
  HealthHrvChart,
  HealthRestingHrChart,
  HealthSleepChart,
  HealthVo2MaxChart,
} from "@/components/health/HealthCharts";
import { getQuickRange } from "@/lib/format";
import type {
  DailyBodyBattery,
  DailyHrv,
  DailyRestingHr,
  DailySleep,
  DailyVo2Max,
} from "@/lib/health";
import { mergeHomeSearchParams } from "@/lib/homeUrl";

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
  /** Whether Health is the selected home tab (gates private URL sync) */
  active: boolean;
  /** Seed values from the address bar on first mount */
  initialFrom: string;
  initialTo: string;
};

/** Default month range when Health has no URL from/to */
export function getDefaultHealthRange() {
  return getQuickRange("month");
}

/**
 * Date-filtered wellness trends: HRV, sleep, body battery, resting HR, VO₂ max.
 * Stays mounted while other home modules are shown so the range persists.
 */
export function HealthModule({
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

  // Sync private Health keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, { from, to });
  }, [active, from, to, router]);

  const loadHealth = useCallback(async (rangeFrom: string, rangeTo: string) => {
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
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load health metrics";
      setError(message);
      setHrv([]);
      setSleep([]);
      setBodyBattery([]);
      setRestingHr([]);
      setVo2Max([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounce range edits so rapid preset clicks do not spam the API
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHealth(from, to);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [from, to, loadHealth]);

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
        <HealthHrvChart rows={hrv} loading={loading} />
        <HealthSleepChart rows={sleep} loading={loading} />
        <HealthBodyBatteryChart rows={bodyBattery} loading={loading} />
        <HealthRestingHrChart rows={restingHr} loading={loading} />
        <HealthVo2MaxChart rows={vo2Max} loading={loading} />
      </section>
    </div>
  );
}
