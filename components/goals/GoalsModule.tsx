"use client";

import { DistanceGoalSection } from "@/components/goals/DistanceGoals";
import { DISTANCE_GOAL_KINDS } from "@/lib/distanceGoalTypes";

type GoalsModuleProps = {
  /** Whether Goals is the selected home tab (gates section refreshes) */
  active: boolean;
};

/**
 * Home module for training goals. Distance periods are separate sections so
 * future goal types can be added as peer sections without nesting.
 */
export function GoalsModule({ active }: GoalsModuleProps) {
  // Page owns `module` in the URL; Goals has no private query keys
  return (
    <div className="goals-module">
      {/* Weekly / monthly distance goals as peer subsections */}
      <div className="goals-module__sections">
        {DISTANCE_GOAL_KINDS.map((definition) => (
          <DistanceGoalSection
            key={definition.id}
            kind={definition.id}
            label={definition.label}
            active={active}
          />
        ))}
      </div>
    </div>
  );
}
