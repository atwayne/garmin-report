import Link from "next/link";

/**
 * Header icon that opens the readonly LLM audit log in a new tab.
 */
export function LlmHistoryButton() {
  return (
    <Link
      href="/llm-history"
      className="app-header__history-btn"
      aria-label="LLM chat history"
      title="LLM chat history"
      target="_blank"
      rel="noopener noreferrer"
    >
      {/* Chat-history icon matches the plan settings button style */}
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M7 8h10M7 12h6"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-4 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  );
}
