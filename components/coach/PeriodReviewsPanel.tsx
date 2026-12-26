"use client";

import { useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { Markdown } from "@/components/ui/Markdown";
import type { CoachReviewPeriod } from "@/lib/coachReviewTypes";
import { fetchJson, useApiResource } from "@/lib/clientApi";
import { formatSavedAt } from "@/lib/format";
import type { ReviewReplyState, SavedReviewSummary } from "./coachTypes";

type PeriodReviewsPanelProps = {
  /** When false, skip loading saved reviews */
  active: boolean;
};

/** GET /api/coach/review list payload */
type CoachReviewsResponse = {
  reviews?: SavedReviewSummary[];
  error?: string;
};

/** Quick-action presets for on-demand weekly / monthly reviews */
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
 * Period Reviews leaf: on-demand weekly/monthly write-ups and saved copies.
 * Reviews never auto-run; they stay an explicit athlete action.
 */
export function PeriodReviewsPanel({ active }: PeriodReviewsPanelProps) {
  const [busy, setBusy] = useState<"idle" | "reviewing" | "saving">("idle");
  /** Which review quick-action is in flight (keeps sibling labels stable) */
  const [activeReviewPreset, setActiveReviewPreset] = useState<
    (typeof REVIEW_QUICK_ACTIONS)[number]["preset"] | null
  >(null);
  const [reviewReply, setReviewReply] = useState<ReviewReplyState | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Local list after a save so the new write-up appears without a refetch flash */
  const [savedOverride, setSavedOverride] = useState<{
    loadedFrom: CoachReviewsResponse | null;
    reviews: SavedReviewSummary[];
  } | null>(null);

  const {
    data: reviewsData,
    loading,
    error: loadError,
  } = useApiResource<CoachReviewsResponse>("/api/coach/review", [active], {
    enabled: active,
  });

  const savedReviews =
    savedOverride && savedOverride.loadedFrom === reviewsData
      ? savedOverride.reviews
      : (reviewsData?.reviews ?? []);

  /** Explicit period-review request from a quick-action button */
  async function handleReview(
    preset: (typeof REVIEW_QUICK_ACTIONS)[number]["preset"],
  ) {
    setBusy("reviewing");
    setActiveReviewPreset(preset);
    setError(null);
    try {
      const data = await fetchJson<{
        review?: string;
        model?: string | null;
        empty?: boolean;
        period?: CoachReviewPeriod;
        error?: string;
      }>("/api/coach/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset }),
      });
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
      const data = await fetchJson<{
        review?: string;
        model?: string | null;
        savedAt?: string | null;
        kind?: "week" | "month";
        from?: string;
        to?: string;
        label?: string;
        error?: string;
      }>("/api/coach/review", {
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
      const savedAt = data.savedAt ?? new Date().toISOString();
      const nextEntry: SavedReviewSummary = {
        review: (data.review ?? reviewReply.review).trim(),
        model: data.model ?? reviewReply.model,
        savedAt,
        kind: data.kind ?? reviewReply.period.kind,
        from: data.from ?? reviewReply.period.from,
        to: data.to ?? reviewReply.period.to,
        label: data.label ?? reviewReply.period.label,
      };
      setReviewReply({
        ...reviewReply,
        review: nextEntry.review,
        model: nextEntry.model,
        savedAt,
        saveError: undefined,
      });
      // Refresh the saved list so the athlete can reopen this write-up later
      setSavedOverride({
        loadedFrom: reviewsData,
        reviews: [
          nextEntry,
          ...savedReviews.filter(
            (entry) =>
              !(entry.kind === nextEntry.kind && entry.from === nextEntry.from),
          ),
        ],
      });
    } catch (err) {
      const saveMessage =
        err instanceof Error ? err.message : "Failed to save coach review";
      setReviewReply({ ...reviewReply, saveError: saveMessage });
    } finally {
      setBusy("idle");
    }
  }

  return (
    <section
      className="panel coach-module"
      aria-labelledby="home-module-tab-period-reviews"
    >
      <div className="coach-module__header">
        <div>
          <h2 className="coach-module__title">Period Reviews</h2>
          <p className="coach-module__copy muted">
            Ask for a weekly or monthly coaching review, then save the write-up
            to revisit later. Reviews never run on their own.
          </p>
        </div>
      </div>

      <div className="coach-tell__actions coach-reviews__actions">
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
      </div>

      <AsyncStatus
        error={error ?? loadError}
        errorClassName="coach-module__error"
      />
      {loading && savedReviews.length === 0 ? (
        <AsyncStatus loading loadingText="Loading saved reviews…" />
      ) : null}
      {busy === "reviewing" ? (
        <p className="muted">Generating period review…</p>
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
      ) : reviewReply || busy === "reviewing" ? null : (
        <p className="muted">No saved period reviews yet.</p>
      )}
    </section>
  );
}
