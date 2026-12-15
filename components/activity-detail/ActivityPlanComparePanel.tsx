"use client";

import type { WorkoutStepComparison } from "@/lib/activities";
import { WorkoutCompareRow } from "@/components/activity-detail/WorkoutCompareRow";

type ActivityPlanComparePanelProps = {
  /** Workout name from FIT comparison, when present */
  workoutName: string | null | undefined;
  visibleSteps: WorkoutStepComparison[];
  intervalsOnly: boolean;
  onIntervalsOnlyChange: (next: boolean) => void;
};

/** Plan-vs-actual table with intervals-only toggle */
export function ActivityPlanComparePanel({
  workoutName,
  visibleSteps,
  intervalsOnly,
  onIntervalsOnlyChange,
}: ActivityPlanComparePanelProps) {
  return (
    <section className="panel">
      <div className="splits-header">
        <h3 className="splits-title">
          {workoutName
            ? `Plan vs actual · ${workoutName}`
            : "Plan vs actual"}
        </h3>
        <label className="toggle">
          <span className="toggle__label">Intervals only</span>
          <input
            type="checkbox"
            role="switch"
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            className="toggle__input"
            checked={intervalsOnly}
            aria-checked={intervalsOnly}
            onChange={(event) => onIntervalsOnlyChange(event.target.checked)}
          />
          <span className="toggle__track" aria-hidden="true">
            <span className="toggle__thumb" />
          </span>
        </label>
      </div>
      {visibleSteps.length === 0 ? (
        <p className="muted">
          {intervalsOnly
            ? "No interval steps to compare. Turn off “Intervals only” to see all matched steps."
            : "No matched plan steps to compare."}
        </p>
      ) : (
        <div className="activity-list-wrap">
          <table className="splits-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Type</th>
                <th>Planned dist</th>
                <th>Actual dist</th>
                <th>Planned pace</th>
                <th>Actual pace</th>
              </tr>
            </thead>
            <tbody>
              {visibleSteps.map((step, index) => (
                <WorkoutCompareRow
                  key={`${step.stepIndex}-${step.executionIndex}`}
                  step={step}
                  displayIndex={index + 1}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
