"use client";

import { useId, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { YearlyReportCard } from "@/components/workouts/share/YearlyReportCard";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  bakeShareThumbnailPaint,
  waitForShareThumbnailSvgs,
} from "@/lib/shareThumbnailPaint";
import { preloadCourseThumbnails } from "@/lib/useCourseThumbnail";
import { yearlyReportFilename, yearlyReportYear } from "@/lib/yearlyReport";

type YearlyReportProps = {
  activities: ActivitySummary[];
  totals: ActivityTotals | null;
  from: string;
  to: string;
  /** Disable while data is loading or empty */
  disabled?: boolean;
};

/** Trigger a browser download for a PNG data URL */
function downloadPng(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.download = filename;
  link.href = dataUrl;
  link.click();
}

/** Year-only poster export: dense course mosaic on an iPhone canvas */
export function YearlyReport({
  activities,
  totals,
  from,
  to,
  disabled = false,
}: YearlyReportProps) {
  const [open, setOpen] = useState(false);
  // Hold the poster until the thumbnail cache is warm so 400 fetches stay bounded
  const [thumbsReady, setThumbsReady] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "error">(
    "idle",
  );
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  // Ignore a preload that finishes after the dialog has already closed
  const loadGenRef = useRef(0);
  const canExport = !disabled && totals != null && totals.count > 0;
  const year = yearlyReportYear(from);

  /** Open the poster dialog, then warm every course SVG with a concurrency cap */
  function openYearlyDialog() {
    const gen = loadGenRef.current + 1;
    loadGenRef.current = gen;
    setSaveState("idle");
    setThumbsReady(false);
    setOpen(true);
    const thumbnailIds = activities
      .filter((activity) => activity.hasFitThumbnail)
      .map((activity) => activity.activityId);
    void preloadCourseThumbnails(thumbnailIds).then(() => {
      if (loadGenRef.current === gen) setThumbsReady(true);
    });
  }

  /** Close the poster and drop any in-flight preload completion */
  function closeYearlyDialog() {
    loadGenRef.current += 1;
    setOpen(false);
  }

  /** Capture the yearly poster and download it as a PNG */
  async function handleSaveImage() {
    if (!cardRef.current || saveState === "saving") return;

    setSaveState("saving");
    try {
      const thumbnailIds = activities
        .filter((activity) => activity.hasFitThumbnail)
        .map((activity) => activity.activityId);
      // Warm the SVG cache before waiting for every mosaic cell to mount
      await preloadCourseThumbnails(thumbnailIds);

      const { toPng } = await import("html-to-image");
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });

      if (!cardRef.current) {
        setSaveState("error");
        return;
      }

      // A full year can mount hundreds of SVGs; give the commit extra time
      await waitForShareThumbnailSvgs(
        cardRef.current,
        thumbnailIds.length,
        15_000,
      );

      if (!cardRef.current) {
        setSaveState("error");
        return;
      }

      // Inline strokes so html-to-image keeps the poster colors
      const restorePaint = bakeShareThumbnailPaint(cardRef.current);
      try {
        const dataUrl = await toPng(cardRef.current, {
          pixelRatio: 2,
          cacheBust: true,
        });
        downloadPng(dataUrl, yearlyReportFilename(from, to));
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
        className="yearly-report-trigger"
        disabled={!canExport}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Year ${year}`}
        title={
          canExport
            ? `Open the ${year} course poster`
            : "Load runs in this year to export"
        }
        onClick={openYearlyDialog}
      >
        Year {year}
      </button>

      {totals ? (
        <Modal
          open={open}
          onClose={closeYearlyDialog}
          labelledBy={titleId}
          overlayClassName="share-overlay"
          panelClassName="share-dialog"
          initialFocusRef={closeRef}
        >
          <div className="share-dialog__chrome">
            <div className="share-dialog__intro">
              <h2 id={titleId} className="share-dialog__title">
                Yearly report · {year}
              </h2>
              <p className="share-dialog__hint">
                {saveState === "error"
                  ? "Could not save the image. Try again."
                  : "Save this iPhone-size poster of every course this year."}
              </p>
            </div>
            <div className="share-dialog__actions">
              <button
                type="button"
                className="share-dialog__save"
                disabled={saveState === "saving" || !thumbsReady}
                aria-busy={saveState === "saving" || !thumbsReady}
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
                aria-label="Close yearly report"
                onClick={closeYearlyDialog}
              >
                Close
              </button>
            </div>
          </div>

          {thumbsReady ? (
            <YearlyReportCard
              activities={activities}
              totals={totals}
              from={from}
              to={to}
              cardRef={cardRef}
            />
          ) : (
            <p className="yearly-report__loading">Loading course thumbnails…</p>
          )}
        </Modal>
      ) : null}
    </>
  );
}
