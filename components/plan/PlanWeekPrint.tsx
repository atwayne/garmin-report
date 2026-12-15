"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { isPlanRestDay } from "@/lib/planOverview";
import type { PlanDayWorkout } from "@/lib/planTypes";

type PlanWeekPrintProps = {
  /** Upcoming-week prescription from the structured plan */
  days: PlanDayWorkout[];
  /** Linked race name for the print header (optional) */
  eventName?: string;
  /** Linked race date YYYY-MM-DD (optional) */
  eventDate?: string;
};

/**
 * Open the browser print dialog for the fridge-friendly week sheet.
 * Sets a document flag so @media print CSS can hide interactive chrome.
 */
export function printPlanWeek(): void {
  document.documentElement.dataset.printing = "plan-week";

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    delete document.documentElement.dataset.printing;
    window.removeEventListener("afterprint", cleanup);
  };

  window.addEventListener("afterprint", cleanup);
  // Let the dataset flag apply before the print preview builds
  window.setTimeout(() => {
    window.print();
  }, 0);
}

/**
 * Print-only upcoming week sheet (ported to document.body).
 * Hidden on screen; shown only when printing via data-printing="plan-week".
 */
export function PlanWeekPrint({
  days,
  eventName,
  eventDate,
}: PlanWeekPrintProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || days.length === 0) return null;

  const rangeStart = days[0]?.date ?? "";
  const rangeEnd = days[days.length - 1]?.date ?? rangeStart;
  const goalLabel = eventName?.trim()
    ? `${eventName.trim()}${eventDate?.trim() ? ` · ${eventDate.trim()}` : ""}`
    : null;

  return createPortal(
    <section
      className="plan-week-print"
      aria-hidden="true"
      data-testid="plan-week-print"
    >
      <header className="plan-week-print__header">
        <h1 className="plan-week-print__title">Upcoming training week</h1>
        <p className="plan-week-print__range">
          {rangeStart}
          {rangeEnd && rangeEnd !== rangeStart ? ` → ${rangeEnd}` : ""}
        </p>
        {goalLabel ? (
          <p className="plan-week-print__goal">Goal: {goalLabel}</p>
        ) : null}
      </header>

      <ol className="plan-week-print__days">
        {days.map((day) => {
          const rest = isPlanRestDay(day);
          return (
            <li
              key={day.date}
              className={
                rest
                  ? "plan-week-print__day plan-week-print__day--rest"
                  : "plan-week-print__day"
              }
            >
              <div className="plan-week-print__day-head">
                <span className="plan-week-print__dow">{day.dayOfWeek}</span>
                <span className="plan-week-print__date">{day.date}</span>
                <span
                  className={`plan-week-print__type plan-week-print__type--${day.type.toLowerCase()}`}
                >
                  {day.type}
                </span>
                {day.distanceKm != null ? (
                  <span className="plan-week-print__distance">
                    {day.distanceKm} km
                  </span>
                ) : null}
              </div>
              <div className="plan-week-print__day-title">
                {day.title || (rest ? "Rest" : day.type)}
              </div>
              {day.description ? (
                <div className="plan-week-print__day-description">
                  {day.description}
                </div>
              ) : null}
              {day.notes ? (
                <div className="plan-week-print__day-notes">{day.notes}</div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>,
    document.body,
  );
}

/** Printer glyph for the upcoming-days heading action */
export function PrintWeekIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6 9V3h12v6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="6"
        y="13"
        width="12"
        height="8"
        rx="1"
        stroke="currentColor"
        strokeWidth="1.75"
      />
    </svg>
  );
}
