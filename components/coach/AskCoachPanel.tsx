"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { EditIcon } from "@/components/ui/icons";
import { Markdown } from "@/components/ui/Markdown";
import type { CoachReviewPeriod } from "@/lib/coachReviewTypes";
import { formatSavedAt } from "@/lib/format";
import type {
  CoachMemoryView,
  ReviewReplyState,
  SavedReviewSummary,
} from "./coachTypes";

type AskCoachPanelProps = {
  /** Shell-owned setter so replies can refresh the shared memory list */
  setMemories: Dispatch<SetStateAction<CoachMemoryView[]>>;
  /** Saved period reviews loaded by the CoachModule shell */
  savedReviews: SavedReviewSummary[];
  /** Shell-owned setter so saving a review updates the shared list */
  setSavedReviews: Dispatch<SetStateAction<SavedReviewSummary[]>>;
  /** Shared error message (load + action failures) */
  error: string | null;
  /** Shell-owned error setter */
  setError: (error: string | null) => void;
};

/** Quick-action presets aligned under the Tell Coach input */
export const REVIEW_QUICK_ACTIONS = [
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

/**
 * Ask Coach leaf: Tell Coach composer, period reviews, and saved reviews.
 * Period reviews run only from explicit quick-action clicks.
 */
export function AskCoachPanel({
  setMemories,
  savedReviews,
  setSavedReviews,
  error,
  setError,
}: AskCoachPanelProps) {
  // Ask Coach opens the composer by default so the leaf is immediately usable
  const [composerOpen, setComposerOpen] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<
    "idle" | "sending" | "reviewing" | "saving"
  >("idle");
  /** Which review quick-action is in flight (keeps sibling labels stable) */
  const [activeReviewPreset, setActiveReviewPreset] = useState<
    (typeof REVIEW_QUICK_ACTIONS)[number]["preset"] | null
  >(null);
  const [reply, setReply] = useState<string | null>(null);
  const [replyModel, setReplyModel] = useState<string | null>(null);
  const [reviewReply, setReviewReply] = useState<ReviewReplyState | null>(null);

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

  return (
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
          aria-label={composerOpen ? "Collapse Tell Coach" : "Expand Tell Coach"}
          title={composerOpen ? "Collapse Tell Coach" : "Tell Coach"}
          onClick={() => setComposerOpen((prev) => !prev)}
        >
          <EditIcon />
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

      <AsyncStatus error={error} errorClassName="coach-module__error" />

      {reply ? (
        <div className="coach-tell__reply">
          <p className="coach-response__meta muted">
            Coach reply{replyModel ? ` · via ${replyModel}` : ""}
          </p>
          <Markdown source={reply} className="coach-response__body" />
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
          <Markdown
            source={reviewReply.review}
            className="coach-response__body"
          />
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
                    {entry.savedAt ? ` · ${formatSavedAt(entry.savedAt)}` : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
