"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ActivityList } from "@/components/ActivityList";
import { DateRangeControls } from "@/components/DateRangeControls";
import { MileageChart } from "@/components/MileageChart";
import { ShareReport } from "@/components/ShareReport";
import { TotalsSummary } from "@/components/TotalsSummary";
import { ViewModeToggle } from "@/components/ViewModeToggle";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { getQuickRange } from "@/lib/format";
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

/** Home page wrapper so useSearchParams is under Suspense */
export default function HomePage() {
  return (
    <Suspense fallback={<p className="muted">Loading report…</p>}>
      <HomePageContent />
    </Suspense>
  );
}

/** Date-filtered running report with list or mileage chart views */
function HomePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const defaultRange = useMemo(() => getQuickRange("month"), []);

  const initialFrom = searchParams.get("from") || defaultRange.from;
  const initialTo = searchParams.get("to") || defaultRange.to;
  const initialViewParam = searchParams.get("view");
  const initialView: ViewModeId =
    initialViewParam && isViewModeId(initialViewParam)
      ? initialViewParam
      : DEFAULT_VIEW_MODE;

  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [viewMode, setViewMode] = useState<ViewModeId>(initialView);
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  const [totals, setTotals] = useState<ActivityTotals | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const queryString = useMemo(() => {
    const params = new URLSearchParams({ from, to });
    // Only put non-default view in the URL so list links stay clean
    if (viewMode !== DEFAULT_VIEW_MODE) {
      params.set("view", viewMode);
    }
    return params.toString();
  }, [from, to, viewMode]);

  // Keep the address bar in sync so detail back-links restore the range/view
  useEffect(() => {
    router.replace(`/?${queryString}`, { scroll: false });
  }, [queryString, router]);

  const loadActivities = useCallback(async (rangeFrom: string, rangeTo: string) => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ from: rangeFrom, to: rangeTo });
      const response = await fetch(`/api/activities?${params.toString()}`);
      const data = (await response.json()) as ActivitiesResponse;

      if (!response.ok) {
        throw new Error(data.error ?? "Failed to load activities");
      }

      setActivities(data.activities);
      setTotals(data.totals);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to load activities";
      setError(message);
      setActivities([]);
      setTotals(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadActivities(from, to);
  }, [from, to, loadActivities]);

  // Detail pages only need the date range when returning to the list
  const listQueryString = useMemo(
    () => new URLSearchParams({ from, to }).toString(),
    [from, to],
  );

  return (
    <main className="home">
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
    </main>
  );
}
