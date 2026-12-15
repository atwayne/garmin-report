"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ActivityList } from "@/components/workouts/ActivityList";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
import { TotalsSummary } from "@/components/workouts/TotalsSummary";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  fetchActivitiesCached,
  peekActivitiesCache,
} from "@/lib/activitiesClient";
import { mergeHomeSearchParams } from "@/lib/homeUrl";
import { dedupeTagNames } from "@/lib/tagTypes";
import type { AdvancedFilters } from "@/lib/workoutFilters";

/** Rarely opened overlay — keep out of the initial Workouts chunk */
const AdvancedFilterDrawer = dynamic(
  () =>
    import("@/components/workouts/AdvancedFilterDrawer").then(
      (mod) => mod.AdvancedFilterDrawer,
    ),
  { loading: () => null },
);

/** Rarely opened overlay — keep out of the initial Workouts chunk */
const ShareReport = dynamic(
  () =>
    import("@/components/workouts/ShareReport").then((mod) => mod.ShareReport),
  { loading: () => null },
);

type WorkoutsModuleProps = {
  /** Whether Workouts is the selected home leaf (gates private URL sync) */
  active: boolean;
  /** Seed values from the address bar on first mount */
  initialFrom: string;
  initialTo: string;
  initialFilters: AdvancedFilters;
};

/** Append advanced filters to a URLSearchParams builder */
function appendAdvancedFilters(
  params: URLSearchParams,
  filters: AdvancedFilters,
) {
  if (filters.raceOnly) {
    params.set("race", "1");
  }
  if (filters.minDistanceKm.trim() !== "") {
    params.set("minKm", filters.minDistanceKm.trim());
  }
  if (filters.maxDistanceKm.trim() !== "") {
    params.set("maxKm", filters.maxDistanceKm.trim());
  }
  for (const tag of dedupeTagNames(filters.tags)) {
    params.append("tag", tag);
  }
}

/**
 * Activity → Workouts leaf: totals + activity list with filters and share.
 * Chart view lives under Activity → Charts (see ChartsModule).
 */
export function WorkoutsModule({
  active,
  initialFrom,
  initialTo,
  initialFilters,
}: WorkoutsModuleProps) {
  const router = useRouter();

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [advancedFilters, setAdvancedFilters] =
    useState<AdvancedFilters>(initialFilters);
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [totals, setTotals] = useState<ActivityTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** Query string last applied to local state (skip refetch when still valid) */
  const loadedQueryRef = useRef<string | null>(null);

  // Sync private Workouts keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, {
      from,
      to,
      // Clear legacy view=chart when landing on the list leaf
      view: null,
      race: advancedFilters.raceOnly ? "1" : null,
      minKm:
        advancedFilters.minDistanceKm.trim() !== ""
          ? advancedFilters.minDistanceKm.trim()
          : null,
      maxKm:
        advancedFilters.maxDistanceKm.trim() !== ""
          ? advancedFilters.maxDistanceKm.trim()
          : null,
      tag: dedupeTagNames(advancedFilters.tags),
    });
  }, [active, from, to, advancedFilters, router]);

  /** Stable query string for the current range + advanced filters */
  const activitiesQuery = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    appendAdvancedFilters(params, advancedFilters);
    return params.toString();
  }, [from, to, advancedFilters]);

  const loadActivities = useCallback(async (query: string) => {
    // Reuse shared cache so Charts with the same range does not hit the network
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

  // Fetch only while visible; debounce filter typing; keep UI when data is valid
  useEffect(() => {
    if (!active) return;
    if (loadedQueryRef.current === activitiesQuery) return;

    // Charts/Workouts share a cache — hydrate immediately when the key already landed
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

  // Detail pages restore module + date range + advanced filters when returning
  const listQueryString = useMemo(() => {
    const params = new URLSearchParams({ module: "workouts", from, to });
    appendAdvancedFilters(params, advancedFilters);
    return params.toString();
  }, [from, to, advancedFilters]);

  return (
    <div className="workouts-module">
      <section className="panel home__toolbar">
        <DateRangeControls
          from={from}
          to={to}
          onChange={(range) => {
            setFrom(range.from);
            setTo(range.to);
          }}
        />
        <div className="home__toolbar-actions">
          <AdvancedFilterDrawer
            value={advancedFilters}
            onChange={setAdvancedFilters}
          />
          <ShareReport
            activities={activities}
            totals={totals}
            from={from}
            to={to}
            disabled={loading}
          />
        </div>
      </section>

      <section className="panel">
        <TotalsSummary totals={totals} loading={loading} />
      </section>

      <section className="panel home__content">
        {error ? <p className="error">{error}</p> : null}
        <ActivityList
          activities={activities}
          queryString={listQueryString}
          loading={loading}
        />
      </section>
    </div>
  );
}
