import { getRunningActivity, getRunningDistanceForRange } from "@/lib/activities";
import {
  applyCoachMemoryUpdates,
  listActiveCoachMemories,
} from "@/lib/coachMemoryDb";
import {
  formatActiveCoachMemoriesPrompt,
  parseCoachMemoryUpdatesFromObject,
} from "@/lib/coachMemoryLlm";
import { isDistanceGoalKind } from "@/lib/distanceGoalTypes";
import {
  isRealIsoDate,
  resolveDistanceGoalPeriod,
} from "@/lib/distanceGoalPeriods";
import { getDistanceGoalTarget } from "@/lib/distanceGoalDb";
import { listRaceEvents } from "@/lib/eventDb";
import { formatEventDistanceKm } from "@/lib/eventTypes";
import { formatDistanceKm } from "@/lib/format";
import { formatHealthMetricsPrompt } from "@/lib/formatHealthPrompt";
import { formatRecentWorkouts } from "@/lib/formatRecentWorkouts";
import { listActivityFueling } from "@/lib/fuelingDb";
import { formatActivityFuelingPrompt } from "@/lib/fuelingTypes";
import { listHealthMetrics } from "@/lib/health";
import { formatGoalLine } from "@/lib/llm/prompts/plan";
import { buildWorkoutMetricsPrompt } from "@/lib/llm/prompts/workoutMetrics";
import { COACH_AGENT_TOOLS } from "@/lib/llm/coachToolCatalog";
import { joinPromptBlocks } from "@/lib/llm/prompts/shared";
import {
  getActivityNote,
  getActivityPlan,
  getPlanDay,
  readSavedTrainingPlan,
} from "@/lib/planDb";
import {
  formatAssociatedPlan,
  formatPlanDay,
  localIsoDate,
} from "@/lib/planRefreshContext";
import { WEEKDAY_LABELS } from "@/lib/planTypes";

export { COACH_AGENT_TOOLS };

/** Inclusive day-span cap so one tool call cannot dump months of history */
const MAX_TOOL_RANGE_DAYS = 62;

/** Parse a tool-call argument JSON object; invalid JSON becomes {} */
function parseToolArgs(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw || "{}") as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to empty args so the tool can return a clear error string
  }
  return {};
}

/** Read a YYYY-MM-DD argument or return an error string */
function readIsoDateArg(
  args: Record<string, unknown>,
  key: string,
): string | { error: string } {
  const value = typeof args[key] === "string" ? args[key].trim() : "";
  if (!isRealIsoDate(value)) {
    return { error: `${key} must be a real YYYY-MM-DD date.` };
  }
  return value;
}

/** Inclusive day count between two YYYY-MM-DD dates */
function inclusiveDayCount(from: string, to: string): number {
  const start = Date.parse(`${from}T00:00:00`);
  const end = Date.parse(`${to}T00:00:00`);
  return Math.round((end - start) / 86_400_000) + 1;
}

/** Validate an inclusive date range for list/health tools */
function readDateRange(
  args: Record<string, unknown>,
): { from: string; to: string } | { error: string } {
  const from = readIsoDateArg(args, "from");
  if (typeof from !== "string") return from;
  const to = readIsoDateArg(args, "to");
  if (typeof to !== "string") return to;
  if (from > to) return { error: "from must be on or before to." };
  if (inclusiveDayCount(from, to) > MAX_TOOL_RANGE_DAYS) {
    return {
      error: `Date range is too large. Ask for at most ${MAX_TOOL_RANGE_DAYS} days.`,
    };
  }
  return { from, to };
}

/** Format the saved plan for get_plan */
function formatPlanToolResult(): string {
  const saved = readSavedTrainingPlan();
  const lines: string[] = [];
  if (saved.goal.eventName.trim() && saved.goal.eventDate.trim()) {
    lines.push(`Goal: ${formatGoalLine(saved.goal)}`);
  } else {
    lines.push("Goal: none saved.");
  }

  const prefs = saved.preferences;
  const days =
    prefs.trainingDays.length > 0
      ? prefs.trainingDays.map((day) => WEEKDAY_LABELS[day]).join(", ")
      : "not set";
  const longRun =
    prefs.longRunDay != null ? WEEKDAY_LABELS[prefs.longRunDay] : "not set";
  const mileage =
    prefs.weeklyMileageMinKm != null && prefs.weeklyMileageMaxKm != null
      ? `${prefs.weeklyMileageMinKm}-${prefs.weeklyMileageMaxKm} km`
      : "not set";
  lines.push(
    "Preferences:",
    `- Training days: ${days}`,
    `- Long run day: ${longRun}`,
    `- Weekly mileage: ${mileage}`,
  );

  if (!saved.plan) {
    lines.push("Structured plan: none saved.");
    return lines.join("\n");
  }

  lines.push(`Summary: ${saved.plan.summary}`);
  if (saved.plan.phases.length === 0) {
    lines.push("Phases: none saved.");
  } else {
    lines.push("Phases:");
    for (const phase of saved.plan.phases) {
      const focus = phase.focus?.trim() ? ` — ${phase.focus.trim()}` : "";
      lines.push(
        `- ${phase.name} (${phase.startDate} → ${phase.endDate})${focus}`,
      );
    }
  }

  if (saved.plan.upcomingDays.length === 0) {
    lines.push("Upcoming days: none saved.");
  } else {
    lines.push("Upcoming days:");
    for (const day of saved.plan.upcomingDays) {
      lines.push(formatPlanDay(day));
    }
  }
  return lines.join("\n");
}

/**
 * Execute one coach-agent tool against local SQLite helpers.
 * Always returns text; missing data is explicit so the model cannot invent it.
 */
export function executeCoachAgentTool(name: string, rawArgs: string): string {
  const args = parseToolArgs(rawArgs);

  try {
    switch (name) {
      case "list_workouts": {
        const range = readDateRange(args);
        if ("error" in range) return range.error;
        return formatRecentWorkouts(range.from, range.to, {
          includeActivityIds: true,
        });
      }
      case "get_workout": {
        const activityId = Number(args.activityId);
        if (!Number.isInteger(activityId) || activityId <= 0) {
          return "activityId must be a positive integer.";
        }
        const activity = getRunningActivity(activityId);
        if (!activity) {
          return `No running workout found for activityId=${activityId}.`;
        }
        const note = getActivityNote(activityId);
        const fuelingText = formatActivityFuelingPrompt(
          listActivityFueling(activityId),
        );
        const associated = getActivityPlan(activityId);
        return joinPromptBlocks([
          `activityId=${activityId}`,
          buildWorkoutMetricsPrompt(activity, note),
          associated ? formatAssociatedPlan(associated) : null,
          fuelingText ?? "Workout fueling: none recorded.",
        ]);
      }
      case "get_health": {
        const range = readDateRange(args);
        if ("error" in range) return range.error;
        return formatHealthMetricsPrompt(
          listHealthMetrics(range.from, range.to),
          range,
        );
      }
      case "get_plan":
        return formatPlanToolResult();
      case "get_plan_day": {
        const date = readIsoDateArg(args, "date");
        if (typeof date !== "string") return date.error;
        const day = getPlanDay(date);
        if (!day) return `No plan prescription found for ${date}.`;
        return formatPlanDay(day);
      }
      case "list_events": {
        const events = listRaceEvents();
        if (events.length === 0) return "No race events on file.";
        return events
          .map((event) => {
            const goal =
              event.goalType === "time" && event.targetTime?.trim()
                ? `target ${event.targetTime.trim()}`
                : "finish (no target time)";
            const marker = event.isPlanTarget ? " [PLAN TARGET]" : "";
            return `- ${event.eventDate}: ${event.name} · ${formatEventDistanceKm(event.distanceKm)} · ${goal}${marker}`;
          })
          .join("\n");
      }
      case "list_memories":
        return formatActiveCoachMemoriesPrompt(listActiveCoachMemories());
      case "get_distance_goals": {
        const kindRaw = typeof args.kind === "string" ? args.kind.trim() : "";
        if (!isDistanceGoalKind(kindRaw)) {
          return "kind must be week or month.";
        }
        const start = readIsoDateArg(args, "start");
        if (typeof start !== "string") return start.error;
        const period = resolveDistanceGoalPeriod(kindRaw, start);
        if (!period) return "Could not resolve that goal period.";
        const targetM = getDistanceGoalTarget(period.kind, period.start);
        const actualM = getRunningDistanceForRange(period.start, period.end);
        return [
          `Distance goal (${period.kind}) ${period.start} → ${period.end}:`,
          `- Target: ${targetM != null ? formatDistanceKm(targetM) : "none set"}`,
          `- Actual: ${formatDistanceKm(actualM)}`,
          `- Today: ${localIsoDate()}`,
        ].join("\n");
      }
      case "update_memories": {
        const updates = parseCoachMemoryUpdatesFromObject(args);
        applyCoachMemoryUpdates(updates);
        return [
          "Memory updates applied.",
          `newMemories=${updates.newMemories.length}`,
          `outdatedMemories=${updates.outdatedMemoryIds.length}`,
        ].join(" ");
      }
      default:
        return `Unknown tool: ${name}`;
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Tool execution failed";
    return `Tool ${name} failed: ${message}`;
  }
}
