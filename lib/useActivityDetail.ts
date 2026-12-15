"use client";

import { useEffect, useState } from "react";
import type { ActivityDetail } from "@/lib/activities";

type UseActivityDetailResult = {
  activity: ActivityDetail | null;
  loading: boolean;
  error: string | null;
};

/**
 * Load a single activity by id for desktop and mobile detail shells.
 * Resets to loading when `id` changes; cancels in-flight fetches on unmount.
 */
export function useActivityDetail(
  id: string | number | null | undefined,
): UseActivityDetailResult {
  const [activity, setActivity] = useState<ActivityDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id == null || id === "") {
      setActivity(null);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const response = await fetch(`/api/activities/${id}`);
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load activity");
        }

        if (!cancelled) {
          setActivity(data as ActivityDetail);
        }
      } catch (err) {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : "Failed to load activity";
          setError(message);
          setActivity(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return { activity, loading, error };
}
