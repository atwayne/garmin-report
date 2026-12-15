"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
import { MileageChart } from "@/components/workouts/MileageChart";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  activitiesRangeQuery,
  fetchActivitiesCached,
  peekActivitiesCache,
} from "@/lib/activitiesClient";
import { getQuickRange } from "@/lib/format";
import { mergeHomeSearchParams } from "@/lib/homeUrl";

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
  /** Query string last applied to local state (skip refetch when still valid) */
  const loadedQueryRef = useRef<string | null>(null);

  // Sync private Charts keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, { from, to });
  }, [active, from, to, router]);

  /** Range-only query shared with Workouts when filters are empty */
  const activitiesQuery = useMemo(
    () => activitiesRangeQuery(from, to),
    [from, to],
  );

  const loadActivities = useCallback(async (query: string) => {
    // Hit the shared cache first so Workouts → Charts reuses the same payload
    const cached = peekActivitiesCache(query);
    if (!cached) {
      setLoading(true);
    }
    setError(null);

    try {
      const data = await fetchActivitiesCached(query);
      setActivities(data.activities);
      setTotals(data.totals);
      loadedQueryRef.current = query;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load activities";
      setError(message);
      setActivities([]);
      setTotals(null);
      loadedQueryRef.current = null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch only while visible; debounce range edits; keep UI when data is valid
  useEffect(() => {
    if (!active) return;
    if (loadedQueryRef.current === activitiesQuery) return;

    // Workouts may have already fetched this range — hydrate without a loading flash
    const cached = peekActivitiesCache(activitiesQuery);
    if (cached) {
      setActivities(cached.activities);
      setTotals(cached.totals);
      setError(null);
      setLoading(false);
      loadedQueryRef.current = activitiesQuery;
      return;
    }

    const timer = window.setTimeout(() => {
      void loadActivities(activitiesQuery);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [active, activitiesQuery, loadActivities]);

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
