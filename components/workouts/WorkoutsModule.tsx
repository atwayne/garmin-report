"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AdvancedFilterDrawer,
  type AdvancedFilters,
} from "@/components/workouts/AdvancedFilterDrawer";
import { ActivityList } from "@/components/workouts/ActivityList";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
import { MileageChart } from "@/components/workouts/MileageChart";
import { ShareReport } from "@/components/workouts/ShareReport";
import { TotalsSummary } from "@/components/workouts/TotalsSummary";
import { ViewModeToggle } from "@/components/shell/ViewModeToggle";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { getQuickRange } from "@/lib/format";
import { mergeHomeSearchParams } from "@/lib/homeUrl";
import { dedupeTagNames } from "@/lib/tagTypes";
import {
  DEFAULT_VIEW_MODE,
  isViewModeId,
  type ViewModeId,
} from "@/lib/viewMode";

type ActivitiesResponse = {
  from: string;
  to: string;
  activities: ActivitySummary[];
  totals: ActivityTotals;
  error?: string;
};

type WorkoutsModuleProps = {
  /** Whether Workouts is the selected home tab (gates private URL sync) */
  active: boolean;
  /** Seed values from the address bar on first mount */
  initialFrom: string;
  initialTo: string;
  initialView: ViewModeId;
  initialFilters: AdvancedFilters;
};

/** Read optional advanced filters from the address bar */
export function readAdvancedFilters(
  searchParams: URLSearchParams,
): AdvancedFilters {
  const raceParam = searchParams.get("race");
  const minKm = searchParams.get("minKm") ?? "";
  const maxKm = searchParams.get("maxKm") ?? "";
  // Repeated tag= params keep multi-select shareable in the URL
  const tags = dedupeTagNames(searchParams.getAll("tag"));
  return {
    raceOnly: raceParam === "1" || raceParam === "true",
    minDistanceKm: minKm,
    maxDistanceKm: maxKm,
    tags,
  };
}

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

/** Parse list/chart view from URL, falling back to the default */
export function readInitialView(searchParams: URLSearchParams): ViewModeId {
  const viewParam = searchParams.get("view");
  return viewParam && isViewModeId(viewParam) ? viewParam : DEFAULT_VIEW_MODE;
}

/** Default month range used when the URL has no from/to */
export function getDefaultWorkoutRange() {
  return getQuickRange("month");
}

/**
 * Date-filtered running report with list or mileage chart views.
 * Stays mounted while other home modules are shown so filters/data persist.
 */
export function WorkoutsModule({
  active,
  initialFrom,
  initialTo,
  initialView,
  initialFilters,
}: WorkoutsModuleProps) {
  const router = useRouter();

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [viewMode, setViewMode] = useState<ViewModeId>(initialView);
  const [advancedFilters, setAdvancedFilters] =
    useState<AdvancedFilters>(initialFilters);
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [totals, setTotals] = useState<ActivityTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Sync private Workouts keys only while visible; the page owns `module`
  useEffect(() => {
    if (!active) return;
    mergeHomeSearchParams(router, {
      from,
      to,
      // Omit default view so list links stay clean
      view: viewMode !== DEFAULT_VIEW_MODE ? viewMode : null,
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
  }, [active, from, to, viewMode, advancedFilters, router]);

  const loadActivities = useCallback(
    async (
      rangeFrom: string,
      rangeTo: string,
      filters: AdvancedFilters,
    ) => {
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({
          from: rangeFrom,
          to: rangeTo,
        });
        appendAdvancedFilters(params, filters);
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

  // Debounce distance typing so partial numbers don't spam the API
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadActivities(from, to, advancedFilters);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [from, to, advancedFilters, loadActivities]);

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
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
          <ShareReport
            activities={activities}
            totals={totals}
            from={from}
            to={to}
            disabled={loading}
          />
        </div>
      </section>

      {viewMode === "list" ? (
        <>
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
        </>
      ) : (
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
      )}
    </div>
  );
}
