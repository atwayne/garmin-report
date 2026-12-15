"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DateRangeControls } from "@/components/ui/DateRangeControls";
import { MileageChart } from "@/components/workouts/MileageChart";
import {
  activitiesRangeQuery,
  type ActivitiesListResponse,
} from "@/lib/activitiesClient";
import { useApiResource } from "@/lib/clientApi";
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
  const activitiesUrl = `/api/activities?${activitiesQuery}`;

  // Shared GET cache with Workouts; debounce range edits; abort on change
  const { data, loading, error } = useApiResource<ActivitiesListResponse>(
    activitiesUrl,
    [activitiesQuery],
    { enabled: active, cache: true, debounceMs: 250 },
  );

  const activities = data?.activities ?? [];
  const totals = data?.totals ?? null;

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
