import { dedupeTagNames } from "@/lib/tagTypes";

/** Advanced list filters controlled from the home toolbar drawer */
export type AdvancedFilters = {
  raceOnly: boolean;
  /** Empty string means no minimum bound */
  minDistanceKm: string;
  /** Empty string means no maximum bound */
  maxDistanceKm: string;
  /** Selected athlete tags (case-insensitive); empty means no tag filter */
  tags: string[];
};

export const DEFAULT_ADVANCED_FILTERS: AdvancedFilters = {
  raceOnly: false,
  minDistanceKm: "",
  maxDistanceKm: "",
  tags: [],
};

/** True when any advanced filter differs from the defaults */
export function hasActiveAdvancedFilters(value: AdvancedFilters): boolean {
  return (
    value.raceOnly ||
    value.minDistanceKm.trim() !== "" ||
    value.maxDistanceKm.trim() !== "" ||
    value.tags.length > 0
  );
}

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
