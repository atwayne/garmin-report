import {
  buildCoachMemoryInstructions,
  formatActiveCoachMemoriesPrompt,
} from "@/lib/coachMemoryLlm";
import { formatEventDistanceKm, type RaceEvent } from "@/lib/eventTypes";
import type { LlmChatMessage } from "@/lib/llm/types";
import { localIsoDate } from "@/lib/planRefreshContext";
import {
  WEEKDAY_LABELS,
  resolveAgentInstruction,
  type PlanBuildMode,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type StructuredTrainingPlan,
} from "@/lib/planTypes";

/** Optional Garmin history blocks attached to a refresh prompt */
export type PlanPromptContext = {
  workoutsText?: string | null;
  sleepText?: string | null;
  hrvText?: string | null;
};

/** Today's local calendar date as YYYY-MM-DD for the prompt window */
function todayIsoDate(): string {
  return localIsoDate();
}

/** Human-readable goal line matching the UI copy (includes distance when known) */
export function formatGoalLine(goal: PlanGoal): string {
  const distance =
    goal.distanceKm != null && goal.distanceKm > 0
      ? ` (${formatEventDistanceKm(goal.distanceKm)})`
      : "";
  const finishGoal =
    goal.goalType === "finish" || !goal.targetTime.trim()
      ? "goal: finish"
      : `target ${goal.targetTime.trim()}`;
  return `Training for ${goal.eventName.trim()}${distance} on ${goal.eventDate.trim()}, ${finishGoal}`;
}

/** Compact upcoming/past races block so the coach can schedule around them */
function formatEventsBlock(events: RaceEvent[]): string {
  if (events.length === 0) return "No race events on file.";
  return events
    .map((event) => {
      const distance = formatEventDistanceKm(event.distanceKm);
      const goal =
        event.goalType === "time" && event.targetTime?.trim()
          ? `target ${event.targetTime.trim()}`
          : "finish (no target time)";
      const marker = event.isPlanTarget ? " [PLAN TARGET]" : "";
      return `- ${event.eventDate}: ${event.name} · ${distance} · ${goal}${marker}`;
    })
    .join("\n");
}

/** Compact preferences block for the LLM user prompt */
function formatPreferencesBlock(preferences: PlanPreferences): string {
  const days = preferences.trainingDays
    .map((day) => WEEKDAY_LABELS[day])
    .join(", ");
  const longRun =
    preferences.longRunDay != null
      ? WEEKDAY_LABELS[preferences.longRunDay]
      : "not set";
  const mileage = `${preferences.weeklyMileageMinKm}-${preferences.weeklyMileageMaxKm} km`;

  return [
    `Training days: ${days}`,
    `Rest days: all other weekdays`,
    `Long run day: ${longRun}`,
    `Preferred weekly mileage: ${mileage}`,
  ].join("\n");
}

/** Optional prior chat / feedback turns for refine prompts */
function formatMessageHistory(messages: PlanMessage[]): string {
  if (messages.length === 0) return "No prior feedback.";
  return messages
    .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
    .join("\n\n");
}

/** Shared JSON contract for both full builds and 7-day refreshes */
function buildJsonShapeInstructions(): string {
  return [
    "Required JSON shape:",
    "{",
    '  "summary": string,  // 1-3 sentence overview of the plan approach',
    '  "phases": [',
    "    {",
    '      "name": string,       // e.g. Base, Build, Peak, Taper',
    '      "startDate": string, // YYYY-MM-DD',
    '      "endDate": string,   // YYYY-MM-DD',
    '      "focus": string      // short coaching focus for the phase',
    "    }",
    "  ],",
    '  "upcomingDays": [',
    "    {",
    '      "date": string,        // YYYY-MM-DD',
    '      "dayOfWeek": string,   // e.g. Monday',
    '      "type": string,        // run | rest | cross | race',
    '      "title": string,       // short label, e.g. Intervals',
    "      \"description\": string, // workout prescription, e.g. 5*8min@4'00 w/3min Recovery",
    '      "distanceKm": number | null,',
    // Purpose text shown under each upcoming workout in the UI
    '      "notes": string | null  // concise workout-specific purpose (why this session), not a generic reuse',
    "    }",
    "  ],",
    '  "newMemories": [',
    "    {",
    '      "information": string, // newly generated memory text only',
    '      "createdAt": string,   // YYYY-MM-DD',
    '      "expiresAt": string    // YYYY-MM-DD',
    "    }",
    "  ],",
    '  "outdatedMemories": [',
    '    { "id": number }         // existing memories that are no longer relevant',
    "  ]",
    "}",
  ].join("\n");
}

/**
 * System prompt forces a strict JSON object so the response can be parsed.
 * Refresh mode keeps macro phases stable and retunes only the next 7 days.
 * Athlete-customized agent instructions are appended as standing coaching principles.
 */
export function buildPlanSystemPrompt(
  mode: PlanBuildMode,
  agentInstruction: string,
): string {
  const commonRules = [
    "- upcomingDays must contain exactly 7 entries starting from today (local calendar), one per day.",
    "- Respect training days vs rest days from the athlete preferences.",
    "- Put the long run on the preferred long-run day when that day falls in the 7-day window.",
    "- Stay near the preferred weekly mileage across the 7 days.",
    "- Use concise workout descriptions athletes can execute (pace as min'sec per km when relevant).",
    "- Rest days still appear in upcomingDays with type \"rest\" and a clear title/description.",
    // Ask the model for a purpose line the UI can show under each workout
    '- For each non-rest upcoming day, set notes to one concise sentence explaining the purpose of that specific workout (e.g. "Short, high-intensity intervals help build your aerobic power and may improve VO₂ max."). Tailor notes to the workout; do not reuse the same generic note. Rest days may use null notes.',
  ];

  // Standing principles from Workout preferences (or the built-in default)
  const coachingPrinciples = [
    "",
    "Athlete-customized coaching principles (follow these while producing the plan):",
    resolveAgentInstruction(agentInstruction),
  ];

  if (mode === "refresh") {
    return [
      "You are an experienced running coach refreshing the athlete's near-term week.",
      "Respond with a single JSON object only. Do not wrap it in markdown fences.",
      "Do not include any keys other than those defined below.",
      buildCoachMemoryInstructions(),
      "",
      buildJsonShapeInstructions(),
      "",
      "Rules:",
      "- This is a light refresh, NOT a periodization rewrite.",
      "- Keep the existing phases exactly as given (same names, dates, and focus).",
      "- Only retune upcomingDays for the next 7 days based on recent recorded work and optional recovery data.",
      "- Leave today's plan unchanged if already completed. Put any suggested second run for the same day in the primary run's notes.",
      "- Typical case: a quality session scheduled for tomorrow was already completed early — redistribute load, avoid stacking hard days, and do not invent a new phase structure.",
      "- If a hard/quality session appears in recent recorded workouts, do not prescribe another hard session on the same or next day unless the athlete explicitly asks.",
      "- Mention briefly in summary what changed in the upcoming week.",
      ...commonRules,
      ...coachingPrinciples,
    ].join("\n");
  }

  return [
    "You are an experienced running coach designing a marathon / race training plan.",
    "Respond with a single JSON object only. Do not wrap it in markdown fences.",
    "Do not include any keys other than those defined below.",
    buildCoachMemoryInstructions(),
    "",
    buildJsonShapeInstructions(),
    "",
    "Rules:",
    "- phases must cover from today through the race date (inclusive), contiguous, non-overlapping.",
    ...commonRules,
    ...coachingPrinciples,
  ].join("\n");
}

/** Inputs used to assemble the plan user prompt */
export type PlanUserPromptInput = {
  goal: PlanGoal;
  preferences: PlanPreferences;
  extraNotes: string;
  existingPlan: StructuredTrainingPlan | null;
  messages: PlanMessage[];
  mode?: PlanBuildMode;
  context?: PlanPromptContext;
  /** Athlete race calendar from the Events module */
  events?: RaceEvent[];
};

/** User prompt assembled from goal, prefs, optional notes, and prior plan */
export function buildPlanUserPrompt(input: PlanUserPromptInput): string {
  const today = todayIsoDate();
  const mode = input.mode ?? "build";
  const sections = [
    `Today's date: ${today}`,
    `Mode: ${mode === "refresh" ? "refresh upcoming 7 days (keep phases)" : "build or refine full plan"}`,
    `Goal: ${formatGoalLine(input.goal)}`,
    "",
    "Athlete race events (respect race dates; the PLAN TARGET is the primary goal):",
    formatEventsBlock(input.events ?? []),
    "",
    "Preferences:",
    formatPreferencesBlock(input.preferences),
  ];

  if (input.extraNotes.trim()) {
    sections.push("", "Additional athlete notes:", input.extraNotes.trim());
  }

  // Active memories are standing context for plan generation and week refresh
  sections.push("", formatActiveCoachMemoriesPrompt());

  if (input.messages.length > 0) {
    sections.push("", "Recent feedback history:", formatMessageHistory(input.messages));
  }

  const context = input.context;
  if (context?.workoutsText) {
    sections.push("", context.workoutsText);
  }
  if (context?.sleepText) {
    sections.push("", context.sleepText);
  }
  if (context?.hrvText) {
    sections.push("", context.hrvText);
  }

  if (input.existingPlan) {
    if (mode === "refresh") {
      sections.push(
        "",
        "Existing plan JSON. Keep phases unchanged; rewrite only upcomingDays for the next 7 days:",
        JSON.stringify(input.existingPlan),
      );
    } else {
      sections.push(
        "",
        "Existing plan JSON to refine (preserve good structure; apply feedback):",
        JSON.stringify(input.existingPlan),
      );
    }
  } else {
    sections.push(
      "",
      "No existing plan yet. Create a fresh structured plan from scratch.",
    );
  }

  sections.push(
    "",
    "Return only the JSON object defined in the system instructions.",
  );

  return sections.join("\n");
}

/** Full chat messages for plan build / refresh (easy to review end-to-end) */
export function buildPlanMessages(input: PlanUserPromptInput): LlmChatMessage[] {
  const mode = input.mode ?? "build";
  const agentInstruction = resolveAgentInstruction(
    input.preferences.agentInstruction,
  );
  return [
    {
      role: "system",
      content: buildPlanSystemPrompt(mode, agentInstruction),
    },
    { role: "user", content: buildPlanUserPrompt({ ...input, mode }) },
  ];
}
