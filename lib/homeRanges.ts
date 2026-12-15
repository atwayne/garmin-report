import { getQuickRange } from "@/lib/format";

/** Default month range used when Workouts / Charts have no URL from/to */
export function getDefaultWorkoutRange() {
  return getQuickRange("month");
}

/** Default month range when Health has no URL from/to */
export function getDefaultHealthRange() {
  return getQuickRange("month");
}
