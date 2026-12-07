"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { ActivitySummary, ActivityTotals } from "@/lib/activities";
import {
  formatDate,
  formatDistanceKm,
  formatDuration,
  formatPace,
  guessShareRangeTitle,
} from "@/lib/format";
import {
  grainLabel,
  groupMileageByRange,
  type MileageGroup,
} from "@/lib/mileageGroups";

type ShareReportProps = {
  activities: ActivitySummary[];
  totals: ActivityTotals | null;
  from: string;
  to: string;
  /** Disable while data is loading or empty */
  disabled?: boolean;
};

/** CSS bar height percent for a distance relative to the max bar */
function barHeightPercent(distanceM: number, maxDistanceM: number): number {
  if (maxDistanceM <= 0 || distanceM <= 0) return 0;
  // Keep a visible stub for tiny values so zero-ish bars stay readable
  return Math.max(6, Math.round((distanceM / maxDistanceM) * 100));
}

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

/** Compact non-interactive mileage bars for the share card */
function ShareCardChart({ groups }: { groups: MileageGroup[] }) {
  const maxDistanceM = Math.max(
    ...groups.map((group) => group.totalDistanceM),
    0,
  );

  return (
    <div
      className="share-card__bars"
      role="img"
      aria-label="Mileage chart for the selected range"
    >
      {groups.map((group) => {
        const height = barHeightPercent(group.totalDistanceM, maxDistanceM);
        return (
          <div key={group.key} className="share-card__bar-col">
            <div className="share-card__bar-track">
              <div
                className={
                  group.totalDistanceM > 0
                    ? "share-card__bar"
                    : "share-card__bar share-card__bar--empty"
                }
                style={{ height: `${height}%` }}
              />
            </div>
            <span className="share-card__bar-label">{group.label}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Distance bands that tint thumbnail mosaic cells */
const SHORT_RUN_MAX_M = 7_000;
const LONG_RUN_MIN_M = 21_000;

/** Map a run distance to the mosaic cell color tone */
function distanceThumbTone(
  distanceM: number | null | undefined,
): "light" | "neutral" | "long" {
  const meters = distanceM ?? 0;
  if (meters < SHORT_RUN_MAX_M) return "light";
  if (meters > LONG_RUN_MIN_M) return "long";
  return "neutral";
}

/** Compact course SVG for one mosaic cell (no-op when missing) */
function ShareThumbCellImage({ activityId }: { activityId: number }) {
  const [svgMarkup, setSvgMarkup] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch(
          `/api/activities/${activityId}/thumbnail`,
        );
        if (!response.ok) {
          if (!cancelled) setSvgMarkup(null);
          return;
        }
        const markup = await response.text();
        if (!cancelled) setSvgMarkup(markup);
      } catch {
        if (!cancelled) setSvgMarkup(null);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [activityId]);

  if (!svgMarkup) return null;

  return (
    <div
      className="share-card__thumb-svg"
      // Trusted SVG generated locally by garmin-data from FIT GPS points
      dangerouslySetInnerHTML={{ __html: svgMarkup }}
    />
  );
}

/** One distance-tinted mosaic cell, optionally with a course thumbnail */
function ShareThumbCell({ activity }: { activity: ActivitySummary }) {
  const tone = distanceThumbTone(activity.distanceM);
  const label = [
    activity.activityName?.trim() || "Run",
    formatDistanceKm(activity.distanceM),
  ].join(" · ");

  return (
    <div
      className={`share-card__thumb-cell share-card__thumb-cell--${tone}`}
      title={label}
      aria-label={label}
    >
      {activity.hasFitThumbnail ? (
        <ShareThumbCellImage activityId={activity.activityId} />
      ) : null}
    </div>
  );
}

/**
 * Column count + cell size for the right-side mosaic.
 * Fewer runs get larger thumbnails; denser grids stay compact.
 */
function mosaicLayout(count: number): { columns: number; cellRem: number } {
  if (count <= 0) return { columns: 1, cellRem: 2.25 };

  // Small sets: larger cells, fewer columns
  if (count <= 12) return { columns: count, cellRem: 2.35 };
  if (count <= 24) return { columns: 6, cellRem: 2.1 };
  if (count <= 50) return { columns: 8, cellRem: 1.85 };

  // Larger sets: pack more cells per row with smaller thumbnails
  if (count <= 72) return { columns: 16, cellRem: 1.35 };
  if (count <= 120) return { columns: 20, cellRem: 1.35 };
  return {
    columns: Math.min(28, Math.max(20, Math.ceil(count / 4))),
    cellRem: 1.35,
  };
}

/** Chronological grid of distance-colored course thumbnails */
function ShareThumbnailCells({
  activities,
}: {
  activities: ActivitySummary[];
}) {
  // Oldest → newest so the mosaic reads left-to-right through the range
  const ordered = useMemo(
    () => [...activities].reverse(),
    [activities],
  );
  const { columns, cellRem } = useMemo(
    () => mosaicLayout(ordered.length),
    [ordered.length],
  );

  if (ordered.length === 0) return null;

  return (
    <aside className="share-card__thumbs" aria-label="Run course thumbnails">
      <div
        className="share-card__thumbs-grid"
        role="list"
        style={{
          gridTemplateColumns: `repeat(${columns}, ${cellRem}rem)`,
        }}
      >
        {ordered.map((activity) => (
          <div key={activity.activityId} role="listitem">
            <ShareThumbCell activity={activity} />
          </div>
        ))}
      </div>
    </aside>
  );
}

/** Screenshot-friendly summary card using the active theme tokens */
function ShareCard({
  activities,
  totals,
  from,
  to,
  rangeTitle,
  cardRef,
}: {
  activities: ActivitySummary[];
  totals: ActivityTotals;
  from: string;
  to: string;
  /** Friendly guessed title such as "This year" */
  rangeTitle: string;
  /** DOM node targeted by the PNG export */
  cardRef: RefObject<HTMLElement | null>;
}) {
  const { grain, groups } = useMemo(
    () => groupMileageByRange(activities, from, to),
    [activities, from, to],
  );

  const rangeDates = `${formatDate(from)} – ${formatDate(to)}`;
  const showDateSubtitle = rangeTitle !== rangeDates;

  const metrics = [
    { label: "Runs", value: String(totals.count) },
    { label: "Distance", value: formatDistanceKm(totals.totalDistanceM) },
    { label: "Duration", value: formatDuration(totals.totalDurationS) },
    { label: "Avg pace", value: formatPace(totals.avgPaceSPerKm) },
  ];

  return (
    <article
      ref={cardRef}
      className="share-card"
      aria-label="Shareable running summary"
    >
      <header className="share-card__header">
        <p className="share-card__brand">Garmin Running Report</p>
        <h2 className="share-card__range">{rangeTitle}</h2>
        {showDateSubtitle ? (
          <p className="share-card__range-dates">{rangeDates}</p>
        ) : null}
      </header>

      <div className="share-card__body">
        <div className="share-card__main">
          <div className="share-card__metrics">
            {metrics.map((item) => (
              <div key={item.label} className="share-card__metric">
                <span className="share-card__metric-value">{item.value}</span>
                <span className="share-card__metric-label">{item.label}</span>
              </div>
            ))}
          </div>

          <section className="share-card__chart" aria-label="Mileage chart">
            <div className="share-card__chart-header">
              <h3 className="share-card__chart-title">
                Mileage by {grainLabel(grain)}
              </h3>
              <p className="share-card__chart-subtitle">
                {formatDistanceKm(totals.totalDistanceM)} across {totals.count}{" "}
                {totals.count === 1 ? "run" : "runs"}
              </p>
            </div>
            {groups.length > 0 ? <ShareCardChart groups={groups} /> : null}
          </section>
        </div>

        <ShareThumbnailCells activities={activities} />
      </div>

      <footer className="share-card__footer">
        <span className="share-card__footer-mark">Running summary</span>
      </footer>
    </article>
  );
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
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLElement | null>(null);
  const canShare = !disabled && totals != null && totals.count > 0;
  // Shared by the dialog chrome and the screenshot card headline
  const rangeTitle = useMemo(
    () => guessShareRangeTitle(from, to),
    [from, to],
  );

  // Close on Escape and lock background scroll while the overlay is open
  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // Focus the close control when the dialog opens for keyboard users
  useEffect(() => {
    if (open) {
      closeRef.current?.focus();
      // Reset export feedback whenever the dialog reopens
      setSaveState("idle");
    }
  }, [open]);

  /** Capture the share card DOM node and download it as a PNG */
  async function handleSaveImage() {
    if (!cardRef.current || saveState === "saving") return;

    setSaveState("saving");
    try {
      // Lazy-load so the capture library stays out of the initial bundle
      const { toPng } = await import("html-to-image");
      // Wait a frame so layout/fonts settle before rasterizing
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });

      const dataUrl = await toPng(cardRef.current, {
        pixelRatio: 2,
        cacheBust: true,
      });
      downloadPng(dataUrl, shareImageFilename(from, to));
      setSaveState("idle");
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
        onClick={() => setOpen(true)}
      >
        <ShareIcon />
        <span className="share-trigger__label">Share</span>
      </button>

      {open && totals ? (
        <div
          className="share-overlay"
          role="presentation"
          onClick={(event) => {
            // Only dismiss when clicking the dimmed backdrop
            if (event.target === event.currentTarget) {
              setOpen(false);
            }
          }}
        >
          <div
            className="share-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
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
            />
          </div>
        </div>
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
