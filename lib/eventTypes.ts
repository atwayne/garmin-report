/**
 * Race / event types for the Events module and plan-goal linking.
 * Distances are stored in kilometers; target times use H:MM:SS.
 */

/** How the athlete wants to finish the race */
export type EventGoalType = "time" | "finish";

/** Persisted race event managed in the Events module */
export type RaceEvent = {
  id: number;
  name: string;
  /** ISO calendar date YYYY-MM-DD */
  eventDate: string;
  /** Race distance in kilometers */
  distanceKm: number;
  goalType: EventGoalType;
  /** Target finish time when goalType is "time"; null for finish-only */
  targetTime: string | null;
  createdAt: string;
  updatedAt: string;
  /** True when this event is the linked training-plan target race */
  isPlanTarget: boolean;
};

/** Fields accepted when creating or fully updating an event */
export type RaceEventInput = {
  name: string;
  eventDate: string;
  distanceKm: number;
  goalType: EventGoalType;
  targetTime: string | null;
};

/** Quick-pick race distances shown in the Events form */
export const DISTANCE_PRESETS = [
  { id: "5k", label: "5K", km: 5 },
  { id: "10k", label: "10K", km: 10 },
  { id: "half", label: "Half marathon", km: 21.0975 },
  { id: "marathon", label: "Marathon", km: 42.195 },
] as const;

export type DistancePresetId = (typeof DISTANCE_PRESETS)[number]["id"];

/** Empty create/edit form defaults */
export const EMPTY_RACE_EVENT_INPUT: RaceEventInput = {
  name: "",
  eventDate: "",
  distanceKm: 42.195,
  goalType: "time",
  targetTime: "",
};

/** Type guard for event goal type values from JSON / forms */
export function isEventGoalType(value: string): value is EventGoalType {
  return value === "time" || value === "finish";
}

/** Accept H:MM:SS or HH:MM:SS finish times */
export function isValidEventTargetTime(value: string): boolean {
  return /^\d{1,2}:\d{2}:\d{2}$/.test(value.trim());
}

/** True when date / name / distance / goal fields are valid for save */
export function isRaceEventInputReady(input: RaceEventInput): boolean {
  if (input.name.trim().length === 0) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate.trim())) return false;
  if (!(input.distanceKm > 0) || !Number.isFinite(input.distanceKm)) return false;
  if (!isEventGoalType(input.goalType)) return false;
  if (input.goalType === "time") {
    return (
      input.targetTime != null && isValidEventTargetTime(input.targetTime)
    );
  }
  return true;
}

/** Human-readable distance for lists and LLM prompts */
export function formatEventDistanceKm(distanceKm: number): string {
  // Match common race labels when the stored km is a known preset
  for (const preset of DISTANCE_PRESETS) {
    if (Math.abs(preset.km - distanceKm) < 0.001) return preset.label;
  }
  // Trim trailing zeros for custom distances (e.g. 15 → "15 km")
  const rounded = Math.round(distanceKm * 1000) / 1000;
  return `${rounded} km`;
}

/** One-line summary used in the Events list and plan selector */
export function formatEventSummary(event: {
  name: string;
  eventDate: string;
  distanceKm: number;
  goalType: EventGoalType;
  targetTime: string | null;
}): string {
  const distance = formatEventDistanceKm(event.distanceKm);
  const goal =
    event.goalType === "time" && event.targetTime?.trim()
      ? `target ${event.targetTime.trim()}`
      : "finish";
  return `${event.name.trim()} · ${event.eventDate.trim()} · ${distance} · ${goal}`;
}
