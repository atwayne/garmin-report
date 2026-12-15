"use client";

import { useEffect, useState } from "react";
import type { LlmLogEntry } from "@/lib/planTypes";

/** Fold long prompt/response bodies past this many characters by default */
const FOLD_CHAR_THRESHOLD = 480;

/** Human labels for the feature that triggered each LLM call */
const SOURCE_LABELS: Record<LlmLogEntry["source"], string> = {
  plan: "Training plan",
  coach: "Workout coach",
};

/** Format an ISO timestamp for the history list */
function formatLogTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Whether a message body is long enough to start folded */
function shouldFoldByDefault(text: string): boolean {
  return text.length > FOLD_CHAR_THRESHOLD || text.split("\n").length > 8;
}

type FoldableMessageProps = {
  /** Request / response / error role label */
  label: string;
  /** Full message body */
  text: string;
  /** Optional tone for error messages */
  tone?: "default" | "error";
};

/** Readonly message block that collapses long text behind an expand control */
function FoldableMessage({
  label,
  text,
  tone = "default",
}: FoldableMessageProps) {
  const foldable = shouldFoldByDefault(text);
  const [expanded, setExpanded] = useState(!foldable);

  return (
    <div
      className={`llm-history__message${
        tone === "error" ? " llm-history__message--error" : ""
      }`}
    >
      <div className="llm-history__message-bar">
        <span className="llm-history__message-label">{label}</span>
        {foldable ? (
          <button
            type="button"
            className="llm-history__expand-btn"
            aria-expanded={expanded}
            aria-label={expanded ? `Collapse ${label}` : `Expand ${label}`}
            title={expanded ? "Collapse" : "Expand"}
            onClick={() => setExpanded((prev) => !prev)}
          >
            {/* Chevron rotates when expanded */}
            <svg
              className={`llm-history__expand-icon${
                expanded ? " llm-history__expand-icon--open" : ""
              }`}
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M6 9l6 6 6-6"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        ) : null}
      </div>
      <pre
        className={`llm-history__message-body${
          foldable && !expanded ? " llm-history__message-body--folded" : ""
        }`}
      >
        {text}
      </pre>
    </div>
  );
}

/** One audited LLM exchange rendered as request + response bubbles */
function LlmLogCard({ entry }: { entry: LlmLogEntry }) {
  return (
    <article className="llm-history__card">
      <header className="llm-history__card-header">
        <div>
          <h3 className="llm-history__card-title">
            {SOURCE_LABELS[entry.source]}
          </h3>
          <p className="llm-history__card-meta muted">
            {formatLogTime(entry.createdAt)}
            {entry.model ? ` · ${entry.model}` : ""}
          </p>
        </div>
        {/* New memories in theme green; memories the model deleted in theme red */}
        <div className="llm-history__memory-badges">
          <span
            className="llm-history__memory-badge llm-history__memory-badge--new"
            title="New memories"
            aria-label={`${entry.newMemoryCount ?? 0} new memories`}
          >
            {entry.newMemoryCount ?? 0}
          </span>
          <span
            className="llm-history__memory-badge llm-history__memory-badge--deleted"
            title="Deleted memories"
            aria-label={`${entry.deletedMemoryCount ?? 0} deleted memories`}
          >
            {entry.deletedMemoryCount ?? 0}
          </span>
        </div>
      </header>

      <FoldableMessage label="Request" text={entry.request} />

      {entry.response ? (
        <FoldableMessage label="Response" text={entry.response} />
      ) : null}

      {entry.error ? (
        <FoldableMessage label="Error" text={entry.error} tone="error" />
      ) : null}
    </article>
  );
}

type LlmHistoryViewProps = {
  /** When false, skip fetch so inactive home panels stay quiet */
  active?: boolean;
};

/**
 * Client list of persisted LLM exchanges for the readonly history leaf.
 * Fetches /api/llm-logs so the page stays consistent with other modules.
 */
export function LlmHistoryView({ active = true }: LlmHistoryViewProps) {
  const [logs, setLogs] = useState<LlmLogEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reload whenever the leaf becomes active so later LLM flows show up
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/llm-logs");
        const payload = (await response.json()) as {
          logs?: LlmLogEntry[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Failed to load LLM history");
        }
        if (!cancelled) {
          setLogs(payload.logs ?? []);
          setError(null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Failed to load LLM history",
          );
          setLogs(null);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [active]);

  if (error) {
    return <p className="error">{error}</p>;
  }

  if (logs == null) {
    return <p className="muted">Loading LLM history…</p>;
  }

  if (logs.length === 0) {
    return (
      <p className="muted">
        No LLM requests logged yet. Build a plan or analyse a workout to see
        history here.
      </p>
    );
  }

  return (
    <div className="llm-history__list">
      {logs.map((entry) => (
        <LlmLogCard key={entry.id} entry={entry} />
      ))}
    </div>
  );
}
