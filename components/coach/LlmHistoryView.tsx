"use client";

import { useState, type ReactNode } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { ChevronIcon } from "@/components/ui/icons";
import { fetchJson, useApiResource } from "@/lib/clientApi";
import type { LlmLogEntry, LlmLogSummary } from "@/lib/planTypes";

/** Fold long prompt/response bodies past this many characters by default */
const FOLD_CHAR_THRESHOLD = 480;

/** Human labels for the feature that triggered each LLM call */
const SOURCE_LABELS: Record<LlmLogSummary["source"], string> = {
  plan: "Training plan",
  coach: "Coach",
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

/** Compact byte size for list metadata (request / response) */
function formatByteSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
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
            <ChevronIcon
              className={`llm-history__expand-icon${
                expanded ? " llm-history__expand-icon--open" : ""
              }`}
            />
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

type LlmLogDetailResponse = {
  log?: LlmLogEntry;
  error?: string;
};

/** One audited LLM exchange: metadata first, bodies loaded when expanded */
function LlmLogCard({ entry }: { entry: LlmLogSummary }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<LlmLogEntry | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** Expand the card and fetch the gzipped body the first time it is opened */
  async function toggleOpen() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (detail || loading) return;

    setLoading(true);
    setError(null);
    try {
      const data = await fetchJson<LlmLogDetailResponse>(
        `/api/llm-logs/${entry.id}`,
      );
      if (!data.log) {
        throw new Error("LLM log body was empty");
      }
      setDetail(data.log);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to load LLM log body";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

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
            {` · ${formatByteSize(entry.requestBytes)} request`}
            {entry.responseBytes > 0
              ? ` · ${formatByteSize(entry.responseBytes)} response`
              : ""}
          </p>
        </div>
        <div className="llm-history__card-actions">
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
          <button
            type="button"
            className="llm-history__expand-btn"
            aria-expanded={open}
            aria-label={open ? "Hide prompt and response" : "Show prompt and response"}
            title={open ? "Collapse" : "Expand"}
            onClick={() => {
              void toggleOpen();
            }}
          >
            <ChevronIcon
              className={`llm-history__expand-icon${
                open ? " llm-history__expand-icon--open" : ""
              }`}
            />
          </button>
        </div>
      </header>

      {/* Failed calls keep a short error on the collapsed card */}
      {!open && entry.error ? (
        <p className="llm-history__error-summary">{entry.error}</p>
      ) : null}

      {open ? (
        loading ? (
          <AsyncStatus loading loadingText="Loading prompt and response…" />
        ) : error ? (
          <AsyncStatus error={error} />
        ) : detail ? (
          <>
            <FoldableMessage label="Request" text={detail.request} />

            {detail.response ? (
              <FoldableMessage label="Response" text={detail.response} />
            ) : null}

            {detail.error ? (
              <FoldableMessage label="Error" text={detail.error} tone="error" />
            ) : null}
          </>
        ) : null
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
type LlmLogsResponse = {
  logs?: LlmLogSummary[];
  error?: string;
};

/**
 * Coach → LLM History leaf: readonly audit of coach-model prompts/responses.
 * Owns the panel chrome formerly in the thin LlmHistoryModule wrapper.
 */
export function LlmHistoryView({ active = true }: LlmHistoryViewProps) {
  // Reload whenever the leaf becomes active so later LLM flows show up
  const { data, loading, error } = useApiResource<LlmLogsResponse>(
    "/api/llm-logs",
    [active],
    { enabled: active },
  );

  const logs = data?.logs ?? null;

  /** Inner list / status body under the shared header */
  let body: ReactNode;
  if (error) {
    body = <AsyncStatus error={error} />;
  } else if (loading || logs == null) {
    body = <AsyncStatus loading loadingText="Loading LLM history…" />;
  } else if (logs.length === 0) {
    body = (
      <AsyncStatus
        empty
        emptyText="No LLM requests logged yet. Build a plan or analyse a workout to see history here."
      />
    );
  } else {
    body = (
      <div className="llm-history__list">
        {logs.map((entry) => (
          <LlmLogCard key={entry.id} entry={entry} />
        ))}
      </div>
    );
  }

  return (
    <section
      className="panel llm-history"
      aria-labelledby="home-module-tab-llm-history"
    >
      <div className="llm-history__header">
        <h2 className="llm-history__title">LLM History</h2>
        <p className="llm-history__copy muted">
          Readonly log of prompts, tool rounds, and responses from the coach
          model. Expand a card to load the full prompt and response.
        </p>
      </div>
      {body}
    </section>
  );
}
