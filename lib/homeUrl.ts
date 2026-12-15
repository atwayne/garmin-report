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

  const query = params.toString();
  router.replace(query ? `/?${query}` : "/", { scroll: false });
}

/** Page-owned write: set `module` while preserving every other query key */
export function setHomeModuleInUrl(
  router: HomeUrlRouter,
  moduleId: HomeModuleId,
): void {
  mergeHomeSearchParams(router, { module: moduleId });
}
