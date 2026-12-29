"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { ShareCard } from "@/components/workouts/share/ShareCard";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import { guessShareRangeTitle } from "@/lib/format";
import {
  bakeShareThumbnailPaint,
  waitForShareThumbnailSvgs,
} from "@/lib/shareThumbnailPaint";
import { preloadCourseThumbnails } from "@/lib/useCourseThumbnail";

type ShareReportProps = {
  activities: ActivitySummary[];
  totals: ActivityTotals | null;
  from: string;
  to: string;
  /** Disable while data is loading or empty */
  disabled?: boolean;
};

/** Build a stable download filename from the selected date range */
function shareImageFilename(from: string, to: string): string {
  return `garmin-running-${from}-to-${to}.png`;
}

/** Trigger a browser download for a PNG data URL */
function downloadPng(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.click();
}

/** Share icon that opens a themed, screenshot-ready summary card */
export function ShareReport({
  activities,
  totals,
  from,
  to,
  disabled = false,
}: ShareReportProps) {
  const [open, setOpen] = useState(false);
  // Idle → saving → saved/error feedback for the PNG export button
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">(
    "idle",
  );
  // Export forces every mosaic cell to fetch so off-screen SVGs are in the DOM
  const [forceLoadThumbs, setForceLoadThumbs] = useState(false);
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const canShare = !disabled && totals != null && totals.count > 0;
  // Shared by the dialog chrome and the screenshot card headline
  const rangeTitle = useMemo(
    () => guessShareRangeTitle(from, to),
    [from, to],
  );

  /** Open the dialog and clear any previous export feedback */
  function openShareDialog() {
    setSaveState("idle");
    setForceLoadThumbs(false);
    setOpen(true);
  }

  /** Capture the share card DOM node and download it as a PNG */
  async function handleSaveImage() {
    if (!cardRef.current || saveState === "saving") return;

    setSaveState("saving");
    // Enable every mosaic cell before preloading so markup can mount into the card
    setForceLoadThumbs(true);
    try {
      const thumbnailIds = activities
        .filter((activity) => activity.hasFitThumbnail)
        .map((activity) => activity.activityId);
      // Bounded concurrency avoids a second stampede when exporting a wide range
      await preloadCourseThumbnails(thumbnailIds);

      // Lazy-load so the capture library stays out of the initial bundle
      const { toPng } = await import("html-to-image");
      // Double rAF: let React commit cached SVGs, then let layout/fonts settle
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      if (!cardRef.current) {
        setSaveState("error");
        return;
      }

      // Force-load mounts markup after the cache is warm; wait for those SVGs
      await waitForShareThumbnailSvgs(cardRef.current, thumbnailIds.length);

      if (!cardRef.current) {
        setSaveState("error");
        return;
      }

      // Inline category strokes so the cloned SVG keeps color without page CSS
      const restorePaint = bakeShareThumbnailPaint(cardRef.current);
      try {
        const dataUrl = await toPng(cardRef.current, {
          pixelRatio: 2,
          cacheBust: true,
        });
        downloadPng(dataUrl, shareImageFilename(from, to));
        setSaveState("idle");
      } finally {
        restorePaint();
      }
    } catch {
      setSaveState("error");
    }
  }

  return (
    <>
      <button
        type="button"
        className="share-trigger"
        disabled={!canShare}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Share running summary"
        title={
          canShare
            ? "Share a screenshot-ready summary"
            : "Load runs in this range to share"
        }
        onClick={openShareDialog}
      >
        <ShareIcon />
      </button>

      {totals ? (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          labelledBy={titleId}
          overlayClassName="share-overlay"
          panelClassName="share-dialog"
          initialFocusRef={closeRef}
        >
          <div className="share-dialog__chrome">
            <div className="share-dialog__intro">
              <h2 id={titleId} className="share-dialog__title">
                Share · {rangeTitle}
              </h2>
              <p className="share-dialog__hint">
                {saveState === "error"
                  ? "Could not save the image. Try again."
                  : "Save this card as an image to post on social media."}
              </p>
            </div>
            <div className="share-dialog__actions">
              <button
                type="button"
                className="share-dialog__save"
                disabled={saveState === "saving"}
                aria-busy={saveState === "saving"}
                onClick={() => {
                  void handleSaveImage();
                }}
              >
                {saveState === "saving" ? "Saving…" : "Save image"}
              </button>
              <button
                ref={closeRef}
                type="button"
                className="share-dialog__close"
                aria-label="Close share summary"
                onClick={() => setOpen(false)}
              >
                Close
              </button>
            </div>
          </div>

          <ShareCard
            activities={activities}
            totals={totals}
            from={from}
            to={to}
            rangeTitle={rangeTitle}
            cardRef={cardRef}
            forceLoadThumbs={forceLoadThumbs}
          />
        </Modal>
      ) : null}
    </>
  );
}

/** Classic share nodes icon for the toolbar trigger */
function ShareIcon() {
  return (
    <svg
      className="share-trigger__icon"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="18" cy="5" r="2.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="6" cy="12" r="2.5" stroke="currentColor" strokeWidth="2" />
      <circle cx="18" cy="19" r="2.5" stroke="currentColor" strokeWidth="2" />
      <path
        d="M8.4 13.2l7.2 4.1M15.6 6.7l-7.2 4.1"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
