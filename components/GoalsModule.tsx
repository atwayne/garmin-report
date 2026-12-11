"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DistanceGoalSection } from "@/components/DistanceGoals";
import { DISTANCE_GOAL_KINDS } from "@/lib/distanceGoalTypes";
import type { HomeModuleId } from "@/lib/homeModule";

type GoalsModuleProps = {
  /** Active home module — used to gate URL sync and refreshes */
  homeModule: HomeModuleId;
};

/**
 * Home module for training goals. Distance periods are separate sections so
 * future goal types can be added as peer sections without nesting.
 */
export function GoalsModule({ homeModule }: GoalsModuleProps) {
  const router = useRouter();
  const active = homeModule === "goals";

  // Keep module=goals in the address bar while Goals is the active tab
  useEffect(() => {
    if (!active) return;
    router.replace("/?module=goals", { scroll: false });
  }, [active, router]);

  return (
    <div className="goals-module">
      <section className="panel goals-module__intro" aria-labelledby="goals-module-title">
        <h2 id="goals-module-title" className="goals-module__title">
          Goals
        </h2>
        <p className="goals-module__copy muted">
          Set training targets and track progress against recorded runs. Each
          section is independent; more goal types can be added later.
        </p>
      </section>

      {/* Weekly / monthly distance goals as peer subsections */}
      <div className="goals-module__sections">
        {DISTANCE_GOAL_KINDS.map((definition) => (
          <DistanceGoalSection
            key={definition.id}
            kind={definition.id}
            label={definition.label}
            unitHint={definition.unitHint}
            active={active}
          />
        ))}
      </div>
    </div>
  );
}
