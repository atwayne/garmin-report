import {
  buildCoachMemoryInstructions,
  formatActiveCoachMemoriesPrompt,
  persistCoachMemoryUpdatesFromResponse,
} from "@/lib/coachMemoryLlm";
import { formatEventDistanceKm, type RaceEvent } from "@/lib/eventTypes";
import { appendLlmLog } from "@/lib/planDb";
import {
  WEEKDAY_LABELS,
  resolveAgentInstruction,
  type PlanBuildMode,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type PlanDayWorkout,
  type PlanPhase,
  type StructuredTrainingPlan,
} from "@/lib/planTypes";
import { localIsoDate } from "@/lib/planRefreshContext";

/** DeepSeek chat completions endpoint (OpenAI-compatible) */
const DEEPSEEK_CHAT_URL = "https://api.deepseek.com/chat/completions";

/** Prefer the fast Flash model for plan generation */
const DEEPSEEK_MODEL = "deepseek-flash";

/** Optional Garmin history blocks attached to a refresh prompt */
export type PlanPromptContext = {
  workoutsText?: string | null;
  sleepText?: string | null;
  hrvText?: string | null;
};

/** Shape returned to the API after a successful plan call */
export type PlanBuildResult = {
  plan: StructuredTrainingPlan;
  model: string;
  rawContent: string;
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
function buildSystemPrompt(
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

/** User prompt assembled from goal, prefs, optional notes, and prior plan */
export function buildPlanUserPrompt(input: {
  goal: PlanGoal;
  preferences: PlanPreferences;
  extraNotes: string;
  existingPlan: StructuredTrainingPlan | null;
  messages: PlanMessage[];
  mode?: PlanBuildMode;
  context?: PlanPromptContext;
  /** Athlete race calendar from the Events module */
  events?: RaceEvent[];
}): string {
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

/** Coerce unknown JSON into a PlanPhase when fields are present */
function parsePhase(value: unknown): PlanPhase | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const name = typeof row.name === "string" ? row.name.trim() : "";
  const startDate = typeof row.startDate === "string" ? row.startDate.trim() : "";
  const endDate = typeof row.endDate === "string" ? row.endDate.trim() : "";
  const focus = typeof row.focus === "string" ? row.focus.trim() : "";
  if (!name || !startDate || !endDate) return null;
  return { name, startDate, endDate, focus };
}

/** Coerce unknown JSON into a day workout when fields are present */
function parseDayWorkout(value: unknown): PlanDayWorkout | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const date = typeof row.date === "string" ? row.date.trim() : "";
  const dayOfWeek = typeof row.dayOfWeek === "string" ? row.dayOfWeek.trim() : "";
  const type = typeof row.type === "string" ? row.type.trim() : "";
  const title = typeof row.title === "string" ? row.title.trim() : "";
  const description =
    typeof row.description === "string" ? row.description.trim() : "";
  if (!date || !title || !description) return null;

  const distanceKm =
    typeof row.distanceKm === "number" && Number.isFinite(row.distanceKm)
      ? row.distanceKm
      : null;
  const notes =
    typeof row.notes === "string" && row.notes.trim()
      ? row.notes.trim()
      : null;

  return {
    date,
    dayOfWeek: dayOfWeek || "—",
    type: type || "run",
    title,
    description,
    distanceKm,
    notes,
  };
}

/**
 * Parse and validate the LLM JSON payload into a StructuredTrainingPlan.
 * Strips accidental markdown fences if the model ignores instructions.
 */
export function parseStructuredTrainingPlan(
  rawContent: string,
): StructuredTrainingPlan {
  let text = rawContent.trim();
  if (text.startsWith("```")) {
    text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Coach returned invalid JSON for the training plan");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("Coach plan JSON must be an object");
  }

  const root = parsed as Record<string, unknown>;
  const summary =
    typeof root.summary === "string" ? root.summary.trim() : "";
  const phasesRaw = Array.isArray(root.phases) ? root.phases : [];
  const daysRaw = Array.isArray(root.upcomingDays) ? root.upcomingDays : [];

  const phases = phasesRaw
    .map(parsePhase)
    .filter((phase): phase is PlanPhase => phase != null);
  const upcomingDays = daysRaw
    .map(parseDayWorkout)
    .filter((day): day is PlanDayWorkout => day != null);

  if (phases.length === 0) {
    throw new Error("Coach plan JSON is missing phases");
  }
  if (upcomingDays.length === 0) {
    throw new Error("Coach plan JSON is missing upcomingDays");
  }

  return {
    summary: summary || "Training plan generated by the coach.",
    phases,
    upcomingDays,
  };
}

/**
 * For refresh mode, keep the saved phase skeleton so a light week tweak
 * cannot rewrite periodization even if the model drifts.
 */
function preservePhasesOnRefresh(
  generated: StructuredTrainingPlan,
  existingPlan: StructuredTrainingPlan | null,
  mode: PlanBuildMode,
): StructuredTrainingPlan {
  if (mode !== "refresh" || !existingPlan?.phases.length) {
    return generated;
  }

  return {
    // Prefer the refresh summary (what changed this week)
    summary: generated.summary || existingPlan.summary,
    phases: existingPlan.phases,
    upcomingDays: generated.upcomingDays,
  };
}

/**
 * Ask DeepSeek to build, refine, or lightly refresh a structured plan as JSON.
 * Uses DEEPSEEK_API_KEY from the server environment (.env.local).
 */
export async function buildTrainingPlanWithDeepseek(input: {
  goal: PlanGoal;
  preferences: PlanPreferences;
  extraNotes: string;
  existingPlan: StructuredTrainingPlan | null;
  messages: PlanMessage[];
  mode?: PlanBuildMode;
  context?: PlanPromptContext;
  /** Race calendar from the Events module for scheduling context */
  events?: RaceEvent[];
}): Promise<PlanBuildResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }

  const mode = input.mode ?? "build";
  const userPrompt = buildPlanUserPrompt({ ...input, mode });
  const agentInstruction = resolveAgentInstruction(
    input.preferences.agentInstruction,
  );
  const systemPrompt = buildSystemPrompt(mode, agentInstruction);
  // Readable audit text for the LLM history page
  const requestLog = [
    `[system]\n${systemPrompt}`,
    "",
    `[user]\n${userPrompt}`,
  ].join("\n");

  const response = await fetch(DEEPSEEK_CHAT_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      // Skip long reasoning for a snappier plan response
      thinking: { type: "disabled" },
      stream: false,
      // Force a JSON object so parsing stays reliable
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  const payload = (await response.json()) as {
    error?: { message?: string };
    model?: string;
    choices?: Array<{ message?: { content?: string | null } }>;
  };

  if (!response.ok) {
    const errorMessage =
      payload.error?.message ?? `DeepSeek request failed (${response.status})`;
    // Persist the failed exchange so history stays complete
    appendLlmLog({
      source: "plan",
      model: payload.model ?? DEEPSEEK_MODEL,
      request: requestLog,
      error: errorMessage,
    });
    throw new Error(errorMessage);
  }

  const rawContent = payload.choices?.[0]?.message?.content?.trim();
  if (!rawContent) {
    const errorMessage = "DeepSeek returned an empty plan response";
    appendLlmLog({
      source: "plan",
      model: payload.model ?? DEEPSEEK_MODEL,
      request: requestLog,
      error: errorMessage,
    });
    throw new Error(errorMessage);
  }

  // Log successful plan call before parse so parse errors still leave a trail
  appendLlmLog({
    source: "plan",
    model: payload.model ?? DEEPSEEK_MODEL,
    request: requestLog,
    response: rawContent,
  });

  const parsed = parseStructuredTrainingPlan(rawContent);
  // Persist memory deltas without changing the structured plan protocol
  persistCoachMemoryUpdatesFromResponse(rawContent);
  const plan = preservePhasesOnRefresh(parsed, input.existingPlan, mode);
  return {
    plan,
    model: payload.model ?? DEEPSEEK_MODEL,
    rawContent,
  };
}
