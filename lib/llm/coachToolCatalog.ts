import type { LlmToolDefinition } from "@/lib/llm/types";

/** JSON schema helper for a required YYYY-MM-DD property */
function isoDateProperty(description: string): Record<string, unknown> {
  return { type: "string", description };
}

/** Tool catalog exposed to the running-coach agent */
export const COACH_AGENT_TOOLS: LlmToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "list_workouts",
      description:
        "List recorded running workouts in an inclusive YYYY-MM-DD range. Returns compact lines with activityId values for get_workout.",
      parameters: {
        type: "object",
        properties: {
          from: isoDateProperty("Inclusive start date YYYY-MM-DD"),
          to: isoDateProperty("Inclusive end date YYYY-MM-DD"),
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_workout",
      description:
        "Load one running workout: metrics, laps, plan-vs-actual, athlete note, fueling, and linked plan.",
      parameters: {
        type: "object",
        properties: {
          activityId: {
            type: "integer",
            description: "Garmin activity id from list_workouts",
          },
        },
        required: ["activityId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_health",
      description:
        "Load sleep, HRV, body battery, resting HR, and running VO2 max for an inclusive date range.",
      parameters: {
        type: "object",
        properties: {
          from: isoDateProperty("Inclusive start date YYYY-MM-DD"),
          to: isoDateProperty("Inclusive end date YYYY-MM-DD"),
        },
        required: ["from", "to"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_plan",
      description:
        "Load the saved training plan: goal, preferences, phases, and upcoming days.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_plan_day",
      description: "Load the saved training-plan prescription for one date.",
      parameters: {
        type: "object",
        properties: {
          date: isoDateProperty("Calendar date YYYY-MM-DD"),
        },
        required: ["date"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_events",
      description: "List race events on the athlete calendar.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_memories",
      description: "List active (unexpired, not deleted) training memories.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "get_distance_goals",
      description:
        "Load the weekly or monthly distance goal and actual running distance for the period containing start.",
      parameters: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            enum: ["week", "month"],
            description: "week or month",
          },
          start: isoDateProperty(
            "Any date in the target week or month, YYYY-MM-DD",
          ),
        },
        required: ["kind", "start"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_memories",
      description:
        "Create durable training memories or mark existing ones outdated. Send only deltas, not the full list.",
      parameters: {
        type: "object",
        properties: {
          newMemories: {
            type: "array",
            description:
              "Newly generated memories with information, createdAt, and expiresAt",
            items: {
              type: "object",
              properties: {
                information: { type: "string" },
                createdAt: { type: "string" },
                expiresAt: { type: "string" },
              },
              required: ["information", "createdAt", "expiresAt"],
            },
          },
          outdatedMemories: {
            type: "array",
            description: "Existing memory ids that are no longer relevant",
            items: {
              anyOf: [
                { type: "integer" },
                {
                  type: "object",
                  properties: { id: { type: "integer" } },
                  required: ["id"],
                },
              ],
            },
          },
        },
      },
    },
  },
];
