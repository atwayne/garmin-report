import type { HomeModuleId } from "@/lib/homeModule";

/** Minimal router surface used by home URL helpers */
type HomeUrlRouter = {
  replace: (href: string, options?: { scroll?: boolean }) => void;
};

/** Patch value: string sets, string[] replaces all values, null/undefined deletes */
export type HomeSearchParamValue = string | string[] | null | undefined;

/**
 * Merge only the caller's owned keys into the current home URL.
 * Reads the live search string so foreign keys are never cleared.
 */
export function mergeHomeSearchParams(
  router: HomeUrlRouter,
  patch: Record<string, HomeSearchParamValue> | URLSearchParams,
): void {
  const params = new URLSearchParams(window.location.search);

  if (patch instanceof URLSearchParams) {
    // Replace every key present in the patch; leave all others alone
    const ownedKeys = new Set(patch.keys());
    for (const key of ownedKeys) {
      params.delete(key);
    }
    for (const [key, value] of patch.entries()) {
      params.append(key, value);
    }
  } else {
    for (const [key, value] of Object.entries(patch)) {
      params.delete(key);
      if (value === null || value === undefined) {
        // Key removed
      } else if (Array.isArray(value)) {
        for (const entry of value) {
          params.append(key, entry);
        }
      } else {
        params.set(key, value);
      }
    }
  }

  const query = serializeHomeSearchParams(params);
  const href = query ? `/?${query}` : "/";
  // Keep location.search current so same-tick merges (e.g. module + from/to)
  // do not clobber each other by reading a stale window.location
  window.history.replaceState(window.history.state, "", href);
  router.replace(href, { scroll: false });
}

/**
 * Serialize home query params with `module` always first for readable URLs.
 * Remaining keys keep their relative insertion order.
 */
export function serializeHomeSearchParams(params: URLSearchParams): string {
  const moduleValue = params.get("module");
  if (moduleValue == null) {
    return params.toString();
  }

  const ordered = new URLSearchParams();
  ordered.set("module", moduleValue);
  for (const [key, value] of params.entries()) {
    if (key === "module") continue;
    ordered.append(key, value);
  }
  return ordered.toString();
}

/** Leaves that own `from` / `to` in the address bar */
const DATE_RANGE_MODULE_IDS: ReadonlySet<HomeModuleId> = new Set([
  "workouts",
  "charts",
  "hrv",
  "sleep",
  "body-battery",
  "resting-hr",
  "vo2-max",
]);

/** Workouts-only advanced filter keys */
const WORKOUT_FILTER_KEYS = ["race", "minKm", "maxKm", "tag"] as const;

/**
 * Page-owned write: set `module` and drop query keys the destination does not own.
 * Switching to Plan / Calendar / Today / etc. strips leftover date-range params;
 * Workouts / Charts / Health keep (or rewrite) from/to while those leaves are open.
 */
export function setHomeModuleInUrl(
  router: HomeUrlRouter,
  moduleId: HomeModuleId,
): void {
  const patch: Record<string, HomeSearchParamValue> = {
    module: moduleId,
    // Legacy Workouts chart toggle — never belongs on a leaf URL anymore
    view: null,
  };

  // Strip date range when the destination leaf does not use it
  if (!DATE_RANGE_MODULE_IDS.has(moduleId)) {
    patch.from = null;
    patch.to = null;
  }

  // Strip Workouts filters whenever leaving the Workouts leaf
  if (moduleId !== "workouts") {
    for (const key of WORKOUT_FILTER_KEYS) {
      patch[key] = null;
    }
  }

  mergeHomeSearchParams(router, patch);
}
