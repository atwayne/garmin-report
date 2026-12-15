"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import type { CoachReviewPeriod } from "@/lib/coachReviewTypes";
import type { CoachMemory } from "@/lib/coachMemoryTypes";
import type { CoachModuleId } from "@/lib/homeModule";

type CoachModuleProps = {
  /** Ask Coach composer vs Training Memories list */
  section: CoachModuleId;
  /** Whether any Coach leaf is selected (gates memory reloads) */
  active: boolean;
};

/** Memory row returned by the Coach APIs */
type CoachMemoryView = CoachMemory & { expired?: boolean };

/** Unsaved / saved period-review reply shown under Tell Coach */
type ReviewReplyState = {
  review: string;
  model: string | null;
  period: CoachReviewPeriod;
  empty: boolean;
  savedAt: string | null;
  saveError?: string;
};

/** One saved period review listed for later revisit */
type SavedReviewSummary = {
  review: string;
  model: string | null;
  savedAt: string | null;
  kind: "week" | "month";
  from: string;
  to: string;
  label: string;
};

/** Quick-action presets aligned under the Tell Coach input */
const REVIEW_QUICK_ACTIONS = [
  {
    preset: "week-current" as const,
    label: "Ask for a weekly review",
  },
  {
    preset: "month-current" as const,
    label: "Ask for a monthly review",
  },
  {
    preset: "week-previous" as const,
    label: "What about last week?",
  },
  {
    preset: "month-previous" as const,
    label: "What about last month?",
  },
];

/** Shared 16×16 stroke icon props for Coach action buttons */
const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  "aria-hidden": true as const,
};

/** Compose glyph used to expand the collapsed Tell Coach input */
function TellCoachIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M4 20h4l10.5-10.5a2.12 2.12 0 0 0-3-3L5 17v3Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 6.5 17.5 10.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Trash glyph for deleting a persisted memory */
function DeleteMemoryIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M3 6h18M9 6V4h6v2M8 6l1 14h6l1-14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Format stored creation / expiration values for the memory list */
function formatMemoryDate(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/** Prefer a readable local timestamp when the saved ISO string parses */
function formatSavedAt(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return savedAt;
  return date.toLocaleString();
}

/**
 * Desktop Coach leaves: Ask Coach (composer + reviews) or Training Memories.
 * Memories can be reviewed and deleted, but not created or edited by hand.
 * Period reviews run only from explicit quick-action clicks.
 */
export function CoachModule({ section, active }: CoachModuleProps) {
  // Page owns `module` in the URL; Coach has no private query keys
  const showAsk = section === "ask-coach";
  const showMemories = section === "training-memories";
  const [memories, setMemories] = useState<CoachMemoryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Ask Coach opens the composer by default so the leaf is immediately usable
  const [composerOpen, setComposerOpen] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<
    "idle" | "sending" | "reviewing" | "saving" | "deleting"
  >("idle");
  /** Which review quick-action is in flight (keeps sibling labels stable) */
  const [activeReviewPreset, setActiveReviewPreset] = useState<
    (typeof REVIEW_QUICK_ACTIONS)[number]["preset"] | null
  >(null);
  const [reply, setReply] = useState<string | null>(null);
  const [replyModel, setReplyModel] = useState<string | null>(null);
  const [reviewReply, setReviewReply] = useState<ReviewReplyState | null>(null);
  const [savedReviews, setSavedReviews] = useState<SavedReviewSummary[]>([]);

  // Reload whenever the Coach tab becomes active so later LLM flows show up
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function loadCoachData() {
      setLoading(true);
      setError(null);
      try {
        const [memoriesResponse, reviewsResponse] = await Promise.all([
          fetch("/api/coach/memories"),
          fetch("/api/coach/review"),
        ]);
        const memoriesData = (await memoriesResponse.json()) as {
          memories?: CoachMemoryView[];
          error?: string;
        };
        const reviewsData = (await reviewsResponse.json()) as {
          reviews?: SavedReviewSummary[];
          error?: string;
        };
        if (!memoriesResponse.ok) {
          throw new Error(memoriesData.error ?? "Failed to load coach memories");
        }
        if (!reviewsResponse.ok) {
          throw new Error(reviewsData.error ?? "Failed to load saved reviews");
        }
        if (cancelled) return;
        setMemories(memoriesData.memories ?? []);
        setSavedReviews(reviewsData.reviews ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load coach data",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCoachData();
    return () => {
      cancelled = true;
    };
  }, [active]);

  /** Submit the Tell Coach message and refresh the memory list */
  async function handleSend() {
    const trimmed = message.trim();
    if (!trimmed) return;
    setBusy("sending");
    setError(null);
    setReviewReply(null);
    try {
      const response = await fetch("/api/coach/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = (await response.json()) as {
        reply?: string;
        model?: string;
        memories?: CoachMemoryView[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to send coach message");
      }
      setReply(data.reply?.trim() || null);
      setReplyModel(data.model ?? null);
      setMemories(data.memories ?? []);
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send coach message",
      );
    } finally {
      setBusy("idle");
    }
  }

  /** Explicit period-review request from a quick-action button */
  async function handleReview(
    preset: (typeof REVIEW_QUICK_ACTIONS)[number]["preset"],
  ) {
    setBusy("reviewing");
    setActiveReviewPreset(preset);
    setError(null);
    setReply(null);
    setReplyModel(null);
    setComposerOpen(true);
    try {
      const response = await fetch("/api/coach/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset }),
      });
      const data = (await response.json()) as {
        review?: string;
        model?: string | null;
        empty?: boolean;
        period?: CoachReviewPeriod;
        memories?: CoachMemoryView[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to generate coach review");
      }
      if (!data.review?.trim() || !data.period) {
        throw new Error("Coach review response was empty");
      }
      setReviewReply({
        review: data.review.trim(),
        model: data.model ?? null,
        period: data.period,
        empty: data.empty === true,
        savedAt: null,
      });
      if (data.memories) setMemories(data.memories);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to generate coach review",
      );
    } finally {
      setBusy("idle");
      setActiveReviewPreset(null);
    }
  }

  /** Persist the current period-review reply for later revisit */
  async function handleSaveReview() {
    if (!reviewReply || reviewReply.savedAt) return;
    setBusy("saving");
    setError(null);
    try {
      const response = await fetch("/api/coach/review", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          review: reviewReply.review,
          model: reviewReply.model,
          kind: reviewReply.period.kind,
          from: reviewReply.period.from,
          to: reviewReply.period.to,
          label: reviewReply.period.label,
        }),
      });
      const data = (await response.json()) as {
        review?: string;
        model?: string | null;
        savedAt?: string | null;
        kind?: "week" | "month";
        from?: string;
        to?: string;
        label?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save coach review");
      }
      const savedAt = data.savedAt ?? new Date().toISOString();
      setReviewReply({
        ...reviewReply,
        review: (data.review ?? reviewReply.review).trim(),
        model: data.model ?? reviewReply.model,
        savedAt,
        saveError: undefined,
      });
      // Refresh the saved list so the athlete can reopen this write-up later
      setSavedReviews((prev) => {
        const nextEntry: SavedReviewSummary = {
          review: (data.review ?? reviewReply.review).trim(),
          model: data.model ?? reviewReply.model,
          savedAt,
          kind: data.kind ?? reviewReply.period.kind,
          from: data.from ?? reviewReply.period.from,
          to: data.to ?? reviewReply.period.to,
          label: data.label ?? reviewReply.period.label,
        };
        const withoutDup = prev.filter(
          (entry) =>
            !(entry.kind === nextEntry.kind && entry.from === nextEntry.from),
        );
        return [nextEntry, ...withoutDup];
      });
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save coach review";
      setReviewReply({ ...reviewReply, saveError: message });
    } finally {
      setBusy("idle");
    }
  }

  /** Soft-delete a memory as the athlete */
  async function handleDelete(memory: CoachMemoryView) {
    setBusy("deleting");
    setError(null);
    try {
      const response = await fetch(`/api/coach/memories/${memory.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete memory");
      }
      setMemories((prev) => prev.filter((entry) => entry.id !== memory.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete memory");
    } finally {
      setBusy("idle");
    }
  }

  return (
    <section
      className="panel coach-module"
      aria-labelledby={`home-module-tab-${section}`}
    >
      {showAsk ? (
        <>
          <div className="coach-module__header">
            <div>
              <h2 className="coach-module__title">Ask Coach</h2>
              <p className="coach-module__copy muted">
                Tell the coach something new, or ask for a weekly or monthly
                review. Saved period reviews stay here for later revisit.
              </p>
            </div>
            <button
              type="button"
              className="coach-module__compose-btn"
              aria-expanded={composerOpen}
              aria-controls="coach-tell-form"
              aria-label={
                composerOpen ? "Collapse Tell Coach" : "Expand Tell Coach"
              }
              title={composerOpen ? "Collapse Tell Coach" : "Tell Coach"}
              onClick={() => setComposerOpen((prev) => !prev)}
            >
              <TellCoachIcon />
            </button>
          </div>

          {composerOpen ? (
            <form
              id="coach-tell-form"
              className="coach-tell"
              onSubmit={(event) => {
                event.preventDefault();
                void handleSend();
              }}
            >
              <label className="plan-chat__label" htmlFor="coach-tell-input">
                Tell Coach
              </label>
              <textarea
                id="coach-tell-input"
                // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                suppressHydrationWarning
                className="plan-chat__input"
                rows={3}
                placeholder="e.g. My left Achilles has been tight after long runs…"
                value={message}
                disabled={busy === "sending" || busy === "reviewing"}
                onChange={(event) => setMessage(event.target.value)}
              />
              {/* Quick reviews + Send (rightmost) — reviews never auto-run */}
              <div className="coach-tell__actions">
                {REVIEW_QUICK_ACTIONS.map((action) => (
                  <button
                    key={action.preset}
                    type="button"
                    className="btn coach-tell__quick-btn"
                    disabled={busy !== "idle"}
                    onClick={() => void handleReview(action.preset)}
                  >
                    {activeReviewPreset === action.preset
                      ? "Reviewing…"
                      : action.label}
                  </button>
                ))}
                <button
                  type="submit"
                  className="btn btn--active coach-tell__send-btn"
                  disabled={busy !== "idle" || message.trim().length === 0}
                >
                  {busy === "sending" ? "Sending…" : "Send"}
                </button>
              </div>
            </form>
          ) : null}

          {error ? <p className="error coach-module__error">{error}</p> : null}

          {reply ? (
            <div className="coach-tell__reply">
              <p className="coach-response__meta muted">
                Coach reply{replyModel ? ` · via ${replyModel}` : ""}
              </p>
              <div className="coach-response__body">
                <ReactMarkdown>{reply}</ReactMarkdown>
              </div>
            </div>
          ) : null}

          {reviewReply ? (
            <div className="coach-tell__reply coach-tell__reply--review">
              <div className="coach-tell__reply-header">
                <p className="coach-response__meta muted">
                  {reviewReply.empty ? "Period review" : "Coach review"}
                  {` · ${reviewReply.period.label}`}
                  {reviewReply.model ? ` · via ${reviewReply.model}` : ""}
                  {reviewReply.savedAt
                    ? ` · Saved ${formatSavedAt(reviewReply.savedAt)}`
                    : ""}
                </p>
                <div className="coach-tell__reply-actions">
                  {!reviewReply.savedAt ? (
                    <button
                      type="button"
                      className="btn btn--active"
                      disabled={busy !== "idle"}
                      onClick={() => void handleSaveReview()}
                    >
                      {busy === "saving" ? "Saving…" : "Save"}
                    </button>
                  ) : (
                    <span className="coach-panel__saved-badge">Saved</span>
                  )}
                </div>
              </div>
              {reviewReply.saveError ? (
                <p className="error">{reviewReply.saveError}</p>
              ) : null}
              <div className="coach-response__body">
                <ReactMarkdown>{reviewReply.review}</ReactMarkdown>
              </div>
            </div>
          ) : null}

          {savedReviews.length > 0 ? (
            <div className="coach-reviews">
              <h3 className="coach-reviews__title">Saved period reviews</h3>
              <ul className="coach-reviews__list">
                {savedReviews.map((entry) => (
                  <li
                    key={`${entry.kind}-${entry.from}`}
                    className="coach-reviews__item"
                  >
                    <button
                      type="button"
                      className="coach-reviews__open"
                      disabled={busy !== "idle"}
                      onClick={() => {
                        setComposerOpen(true);
                        setReply(null);
                        setReplyModel(null);
                        setReviewReply({
                          review: entry.review,
                          model: entry.model,
                          period: {
                            kind: entry.kind,
                            offset: "current",
                            from: entry.from,
                            to: entry.to,
                            periodEnd: entry.to,
                            label: entry.label,
                          },
                          empty: false,
                          savedAt: entry.savedAt,
                        });
                      }}
                    >
                      <span className="coach-reviews__label">{entry.label}</span>
                      <span className="coach-reviews__meta muted">
                        {entry.from} → {entry.to}
                        {entry.savedAt
                          ? ` · ${formatSavedAt(entry.savedAt)}`
                          : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}

      {showMemories ? (
        <>
          <div className="coach-module__header">
            <div>
              <h2 className="coach-module__title">Training Memories</h2>
              <p className="coach-module__copy muted">
                Durable facts the coach keeps for later analysis and plan
                updates. Review or delete them here; they are not hand-created.
              </p>
            </div>
          </div>

          {error ? <p className="error coach-module__error">{error}</p> : null}

          <div className="coach-memories">
            {loading ? (
              <p className="muted">Loading memories…</p>
            ) : memories.length === 0 ? (
              <p className="muted coach-memories__empty">
                No memories yet. The coach creates them from durable facts,
                preferences, injuries, and patterns that should influence later
                requests.
              </p>
            ) : (
              <ul className="coach-memories__list">
                {memories.map((memory) => (
                  <li key={memory.id} className="coach-memories__item">
                    <div className="coach-memories__body">
                      <p className="coach-memories__info">{memory.information}</p>
                      <p className="coach-memories__meta muted">
                        Created {formatMemoryDate(memory.createdAt)}
                        {" · "}
                        Expires {formatMemoryDate(memory.expiresAt)}
                        {memory.expired ? " · Expired" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="events-module__icon-btn"
                      disabled={busy !== "idle"}
                      title="Delete memory"
                      aria-label={`Delete memory: ${memory.information}`}
                      onClick={() => void handleDelete(memory)}
                    >
                      <DeleteMemoryIcon />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
