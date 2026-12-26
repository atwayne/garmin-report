/** Athlete-facing labels for coach-agent tool rounds shown in Ask Coach */
export const COACH_AGENT_TOOL_LABELS = {
  list_workouts: "Looked up workouts",
  get_workout: "Opened a workout",
  get_health: "Checked health metrics",
  get_plan: "Read the training plan",
  get_plan_day: "Read a plan day",
  list_events: "Checked race events",
  list_memories: "Read training memories",
  get_distance_goals: "Checked distance goals",
  update_memories: "Updated training memories",
} as const;

/** Known tool names that have a chat label */
export type CoachAgentToolName = keyof typeof COACH_AGENT_TOOL_LABELS;

/** Structured payload stored in a tool-role chat row */
export type CoachToolStepPayload = {
  /** Raw JSON arguments the model sent */
  arguments: string;
  /** Tool result text returned to the model */
  result: string;
};

/** Label for a tool step, falling back to the raw function name */
export function coachToolLabel(name: string | null | undefined): string {
  if (!name) return "Looked something up";
  if (name in COACH_AGENT_TOOL_LABELS) {
    return COACH_AGENT_TOOL_LABELS[name as CoachAgentToolName];
  }
  return name;
}

/** Persist one tool round as JSON so the chat UI can re-render arguments + result */
export function serializeCoachToolStep(payload: CoachToolStepPayload): string {
  return JSON.stringify({
    arguments: payload.arguments,
    result: payload.result,
  });
}

/** Parse a stored tool-step payload; unknown bodies become a raw result */
export function parseCoachToolStep(content: string): CoachToolStepPayload {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      return {
        arguments:
          typeof record.arguments === "string" ? record.arguments : "",
        result: typeof record.result === "string" ? record.result : content,
      };
    }
  } catch {
    // Fall through to a plain-text result for older or malformed rows
  }
  return { arguments: "", result: content };
}

/** Compact one-line argument preview for a tool-step chip */
export function formatCoachToolArgs(rawArgs: string): string {
  const trimmed = rawArgs.trim();
  if (!trimmed || trimmed === "{}") return "";
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return trimmed;
    }
    const parts = Object.entries(parsed as Record<string, unknown>).map(
      ([key, value]) => `${key}: ${formatArgValue(value)}`,
    );
    return parts.join(" · ");
  } catch {
    return trimmed;
  }
}

/** Keep argument chips short; nested objects stay in the expanded lookup */
const ARG_VALUE_PREVIEW_CHARS = 42;

/** Render one argument value without dumping nested objects in full */
function formatArgValue(value: unknown): string {
  if (typeof value === "string") {
    return value.length > ARG_VALUE_PREVIEW_CHARS
      ? `${value.slice(0, ARG_VALUE_PREVIEW_CHARS - 1)}…`
      : value;
  }
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value == null) return "null";
  if (Array.isArray(value)) {
    return `${value.length} item${value.length === 1 ? "" : "s"}`;
  }
  return "details";
}
