import {
  WEEKDAY_LABELS,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type PlanDayWorkout,
  type PlanPhase,
  type StructuredTrainingPlan,
} from "@/lib/planTypes";

/** DeepSeek chat completions endpoint (OpenAI-compatible) */
const DEEPSEEK_CHAT_URL = "https://api.deepseek.com/chat/completions";

/** Prefer the fast Flash model for plan generation */
const DEEPSEEK_MODEL = "deepseek-flash";

/** Shape returned to the API after a successful plan call */
export type PlanBuildResult = {
  plan: StructuredTrainingPlan;
  model: string;
  rawContent: string;
};

/** Today's local calendar date as YYYY-MM-DD for the prompt window */
function todayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Human-readable goal line matching the UI copy */
export function formatGoalLine(goal: PlanGoal): string {
  return `Training for ${goal.eventName.trim()} on ${goal.eventDate.trim()}, target ${goal.targetTime.trim()}`;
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

/**
 * System prompt forces a strict JSON object so the response can be parsed.
 * Keep property names stable — the parser validates against this contract.
 */
function buildSystemPrompt(): string {
  return [
    "You are an experienced running coach designing a marathon / race training plan.",
    "Respond with a single JSON object only. Do not wrap it in markdown fences.",
    "Do not include any keys other than those defined below.",
    "",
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
    '      "notes": string | null',
    "    }",
    "  ]",
    "}",
    "",
    "Rules:",
    "- phases must cover from today through the race date (inclusive), contiguous, non-overlapping.",
    "- upcomingDays must contain exactly 7 entries starting from today (local calendar), one per day.",
    "- Respect training days vs rest days from the athlete preferences.",
    "- Put the long run on the preferred long-run day when that day falls in the 7-day window.",
    "- Stay near the preferred weekly mileage across the 7 days.",
    "- Use concise workout descriptions athletes can execute (pace as min'sec per km when relevant).",
    "- Rest days still appear in upcomingDays with type \"rest\" and a clear title/description.",
  ].join("\n");
}

/** User prompt assembled from goal, prefs, optional notes, and prior plan */
export function buildPlanUserPrompt(input: {
  goal: PlanGoal;
  preferences: PlanPreferences;
  extraNotes: string;
  existingPlan: StructuredTrainingPlan | null;
  messages: PlanMessage[];
}): string {
  const today = todayIsoDate();
  const sections = [
    `Today's date: ${today}`,
    `Goal: ${formatGoalLine(input.goal)}`,
    "",
    "Preferences:",
    formatPreferencesBlock(input.preferences),
  ];

  if (input.extraNotes.trim()) {
    sections.push("", "Additional athlete notes:", input.extraNotes.trim());
  }

  if (input.messages.length > 0) {
    sections.push("", "Recent feedback history:", formatMessageHistory(input.messages));
  }

  if (input.existingPlan) {
    sections.push(
      "",
      "Existing plan JSON to refine (preserve good structure; apply feedback):",
      JSON.stringify(input.existingPlan),
    );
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
 * Ask DeepSeek to build or refine a structured training plan as JSON.
 * Uses DEEPSEEK_API_KEY from the server environment (.env.local).
 */
export async function buildTrainingPlanWithDeepseek(input: {
  goal: PlanGoal;
  preferences: PlanPreferences;
  extraNotes: string;
  existingPlan: StructuredTrainingPlan | null;
  messages: PlanMessage[];
}): Promise<PlanBuildResult> {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured");
  }

  const userPrompt = buildPlanUserPrompt(input);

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
        { role: "system", content: buildSystemPrompt() },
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
    throw new Error(
      payload.error?.message ?? `DeepSeek request failed (${response.status})`,
    );
  }

  const rawContent = payload.choices?.[0]?.message?.content?.trim();
  if (!rawContent) {
    throw new Error("DeepSeek returned an empty plan response");
  }

  const plan = parseStructuredTrainingPlan(rawContent);
  return {
    plan,
    model: payload.model ?? DEEPSEEK_MODEL,
    rawContent,
  };
}
