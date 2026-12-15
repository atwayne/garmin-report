import Link from "next/link";
import { LlmHistoryView } from "@/components/shell/LlmHistoryView";

/**
 * Readonly audit of every LLM request/response persisted in training_plan.db.
 */
export default function LlmHistoryPage() {
  return (
    <main>
      <Link className="back-link" href="/?module=plan">
        ← Back to plan
      </Link>

      <section className="panel llm-history">
        <div className="llm-history__header">
          <h2 className="llm-history__title">LLM chat history</h2>
          <p className="llm-history__copy muted">
            Readonly log of prompts sent to the coach model and the responses
            that came back.
          </p>
        </div>

        <LlmHistoryView />
      </section>
    </main>
  );
}
