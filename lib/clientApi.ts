"use client";

import { useCallback, useEffect, useState } from "react";

/** JSON bodies from our API routes usually carry `error` on failure */
type JsonErrorBody = {
  error?: string;
};

/** Thrown by fetchJson when the HTTP response is not ok (or JSON is unusable) */
export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * GET/POST JSON helper for client modules.
 * Surfaces `data.error` from failed API responses as ApiError.message.
 */
export async function fetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(url, init);

  let data: (T & JsonErrorBody) | undefined;
  try {
    data = (await response.json()) as T & JsonErrorBody;
  } catch {
    // Abort should propagate as AbortError, not a JSON parse failure
    if (init?.signal?.aborted) {
      throw new DOMException("The operation was aborted.", "AbortError");
    }
    throw new ApiError(
      response.ok
        ? "Invalid JSON response"
        : `Request failed (${response.status})`,
      response.status,
    );
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error ?? `Request failed (${response.status})`,
      response.status,
    );
  }

  return data as T;
}

type CacheEntry<T> = {
  /** In-flight or resolved promise for this URL */
  promise: Promise<T>;
  /** Populated once the request succeeds (skip loading flashes) */
  data?: T;
};

/** Module-level GET cache so identical URLs share one network trip */
const apiGetCache = new Map<string, CacheEntry<unknown>>();

/** Whether init is a cacheable default GET (no body / mutating method) */
function isCacheableGet(init?: RequestInit): boolean {
  if (!init) return true;
  const method = (init.method ?? "GET").toUpperCase();
  if (method !== "GET") return false;
  if (init.body != null) return false;
  return true;
}

/** Peek a completed cache entry without starting a fetch */
export function peekApiCache<T>(url: string): T | undefined {
  return apiGetCache.get(url)?.data as T | undefined;
}

/**
 * Fetch JSON with an in-memory GET cache keyed by URL.
 * Concurrent callers with the same URL share one request.
 * Caller AbortSignals are not attached so one unmount does not cancel siblings.
 */
export function fetchJsonCached<T>(
  url: string,
  init?: RequestInit,
): Promise<T> {
  if (!isCacheableGet(init)) {
    return fetchJson<T>(url, init);
  }

  const existing = apiGetCache.get(url) as CacheEntry<T> | undefined;
  if (existing) {
    return existing.promise;
  }

  const promise = fetchJson<T>(url).then(
    (data) => {
      const entry = apiGetCache.get(url) as CacheEntry<T> | undefined;
      if (entry) {
        entry.data = data;
      }
      return data;
    },
    (err: unknown) => {
      // Drop failed entries so a later retry is not stuck on the error promise
      apiGetCache.delete(url);
      throw err;
    },
  );

  apiGetCache.set(url, { promise });
  return promise;
}

/** Drop one URL or clear the whole GET cache (e.g. after a mutation) */
export function invalidateApiCache(url?: string): void {
  if (url == null) {
    apiGetCache.clear();
    return;
  }
  apiGetCache.delete(url);
}

type UseApiResourceOptions = {
  /** When false, skip fetching and keep the last successful data */
  enabled?: boolean;
  /** Share identical GET URLs via the in-memory cache */
  cache?: boolean;
  /** Debounce refetch after url/deps change (ms); useful for date typing */
  debounceMs?: number;
};

type UseApiResourceResult<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  /** Bust cache (when enabled) and refetch */
  reload: () => void;
};

/**
 * Shared data-loading hook: loading/error state + abort on url/deps change.
 * Keeps the previous `data` while a newer request is in flight.
 */
export function useApiResource<T>(
  url: string | null,
  deps: readonly unknown[] = [],
  options: UseApiResourceOptions = {},
): UseApiResourceResult<T> {
  const { enabled = true, cache = false, debounceMs = 0 } = options;

  // Prefer a completed cache entry during render so Workouts ↔ Charts skip flashes
  const cachedData =
    cache && enabled && url ? peekApiCache<T>(url) : undefined;

  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(() => Boolean(enabled && url));
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const reload = useCallback(() => {
    if (cache && url) {
      invalidateApiCache(url);
    }
    setReloadKey((key) => key + 1);
  }, [cache, url]);

  useEffect(() => {
    if (!enabled || !url) {
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    // Always schedule async so setState is not synchronous in the effect body
    const delay = debounceMs > 0 ? debounceMs : 0;
    const timer = window.setTimeout(() => {
      void (async () => {
        const hadCache = peekApiCache<T>(url) !== undefined;
        if (!hadCache) {
          setLoading(true);
        }
        setError(null);

        try {
          // Cached GETs omit the abort signal so unmounting one consumer is safe
          const result = cache
            ? await fetchJsonCached<T>(url)
            : await fetchJson<T>(url, { signal: controller.signal });
          if (cancelled) return;
          setData(result);
          setError(null);
        } catch (err) {
          if (cancelled) return;
          if (err instanceof DOMException && err.name === "AbortError") return;
          if (err instanceof Error && err.name === "AbortError") return;
          const message =
            err instanceof Error ? err.message : "Request failed";
          setError(message);
          setData(null);
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }
      })();
    }, delay);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearTimeout(timer);
    };
    // Caller-supplied deps intentionally gate refetch alongside url / reload
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deps is the public API
  }, [url, enabled, cache, debounceMs, reloadKey, ...deps]);

  return {
    data: cachedData ?? data,
    loading: cachedData !== undefined ? false : loading,
    error: cachedData !== undefined ? null : error,
    reload,
  };
}
