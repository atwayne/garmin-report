"use client";

import { LlmHistoryView } from "@/components/shell/LlmHistoryView";

type LlmHistoryModuleProps = {
  /** Whether this Coach leaf is selected (gates history reloads) */
  active: boolean;
};

/**
 * Coach → LLM History leaf: readonly audit of coach-model prompts/responses.
 * Mounted as its own home panel (not shared with Ask Coach / Memories).
 */
export function LlmHistoryModule({ active }: LlmHistoryModuleProps) {
  return (
    <section
      className="panel llm-history"
      aria-labelledby="home-module-tab-llm-history"
    >
      <div className="llm-history__header">
        <h2 className="llm-history__title">LLM History</h2>
        <p className="llm-history__copy muted">
          Readonly log of prompts sent to the coach model and the responses
          that came back.
        </p>
      </div>

      <LlmHistoryView active={active} />
    </section>
  );
}
