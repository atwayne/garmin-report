"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
import { MileageChart } from "@/components/workouts/MileageChart";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { getQuickRange } from "@/lib/format";
import { mergeHomeSearchParams } from "@/lib/homeUrl";

type ActivitiesResponse = {
  from: string;
  to: string;
  activities: ActivitySummary[];
  totals: ActivityTotals;
  error?: string;
};

type ChartsModuleProps = {
  /** Whether Charts is the selected home leaf (gates private URL sync) */
  active: boolean;
  /** Seed values from the address bar on first mount */
  initialFrom: string;
  initialTo: string;
};

/** Default month range used when Charts has no URL from/to */
export function getDefaultChartsRange() {
  return getQuickRange("month");
}

/**
 * Activity → Charts leaf: mileage chart with its own date range.
 * Split from Workouts so list and chart are separate nav destinations.
 */
export function ChartsModule({
  active,
  initialFrom,
  initialTo,
}: ChartsModuleProps) {
  const router = useRouter();

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [totals, setTotals] = useState<ActivityTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync private Charts keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, { from, to });
  }, [active, from, to, router]);

  const loadActivities = useCallback(
    async (rangeFrom: string, rangeTo: string) => {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          from: rangeFrom,
          to: rangeTo,
        });
        const response = await fetch(`/api/activities?${params.toString()}`);
        const data = (await response.json()) as ActivitiesResponse;

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load activities");
        }

        setActivities(data.activities);
        setTotals(data.totals);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to load activities";
        setError(message);
        setActivities([]);
        setTotals(null);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Debounce range edits so rapid preset clicks do not spam the API
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadActivities(from, to);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [from, to, loadActivities]);

  return (
    <div className="charts-module">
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

      <section className="panel home__content home__content--chart">
        {error ? <p className="error">{error}</p> : null}
        <MileageChart
          activities={activities}
          from={from}
          to={to}
          totals={totals}
          loading={loading}
          onSelectGroup={(range) => {
            setFrom(range.from);
            setTo(range.to);
          }}
        />
      </section>
    </div>
  );
}
