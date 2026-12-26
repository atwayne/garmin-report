import {
  buildCoachMemoryInstructions,
  formatActiveCoachMemoriesPrompt,
} from "@/lib/coachMemoryLlm";
import { formatGoalLine } from "@/lib/llm/prompts/plan";
import { localIsoDate } from "@/lib/planRefreshContext";
import { readSavedTrainingPlan } from "@/lib/planDb";

/**
 * Standing running-coach identity for the tool-using agent loop.
 * Later slices reuse this prompt with a different pre-attached packet.
 */
export function buildCoachAgentSystemPrompt(): string {
  const saved = readSavedTrainingPlan();
  const contextLines: string[] = [
    `Today's local date: ${localIsoDate()}.`,
  ];

  if (saved.goal.eventName.trim() && saved.goal.eventDate.trim()) {
    contextLines.push(`Current plan goal: ${formatGoalLine(saved.goal)}`);
  } else {
    contextLines.push("Current plan goal: none saved.");
  }
  if (saved.plan?.summary?.trim()) {
    contextLines.push(`Current plan summary: ${saved.plan.summary.trim()}`);
  } else {
    contextLines.push("Current plan summary: none saved.");
  }

  return [
    "You are an experienced running coach talking with the athlete.",
    "Answer in concise, actionable Markdown. Avoid fluff and medical diagnoses.",
    "Use the provided tools to look up local training data when the pre-attached context is not enough.",
    "Use only data returned by tools or included in this prompt. If a slice is missing or empty, say so — never invent workouts, paces, or health readings.",
    "Do not save workout analyses, period reviews, or training plans. Those stay explicit athlete actions.",
    "When you learn a durable fact, preference, injury, or constraint, call update_memories. Do not store recent workout summaries or sleep/HRV snapshots.",
    "After tools return, reply to the athlete in Markdown. Do not wrap the coaching reply in JSON.",
    buildCoachMemoryInstructions(),
    "",
    "Pre-attached athlete context:",
    ...contextLines,
    "",
    formatActiveCoachMemoriesPrompt(),
  ].join("\n");
}
