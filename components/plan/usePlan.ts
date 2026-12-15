"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { toLocalDateString } from "@/lib/format";
import { buildPlanOverview } from "@/lib/planOverview";
import {
  EMPTY_PLAN_GOAL,
  EMPTY_PLAN_PREFERENCES,
  isPlanGoalReady,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type StructuredTrainingPlan,
} from "@/lib/planTypes";

/** API payload shape for GET /api/plan */
export type PlanApiState = {
  goal: PlanGoal;
  preferences: PlanPreferences;
  plan: StructuredTrainingPlan | null;
  model: string | null;
  updatedAt: string | null;
  messages: PlanMessage[];
  /** Planned dates linked to recorded activities (overview completion) */
  completedPlanDates?: string[];
  error?: string;
};

/** Which long-running action (if any) is in flight */
export type PlanBusy =
  | "idle"
  | "saving-goal"
  | "saving-prefs"
  | "building"
  | "refreshing"
  | "saving-plan"
  | "exporting";

/** Options for folding an API payload into local UI state */
export type ApplyPlanApiStateOptions = {
  markUnsaved?: boolean;
  markPersisted?: boolean;
  /** Keep the on-screen draft plan when goal/prefs saves return older JSON */
  preserveLocalPlan?: boolean;
};

type UsePlanOptions = {
  /** Whether Plan is the selected home tab (gates initial plan load) */
  active: boolean;
};

/**
 * Base plan state: loads GET /api/plan, applies API payloads, and derives the
 * overview strip. Mutating actions live in `usePlanActions`.
 */
export function usePlan({ active }: UsePlanOptions) {
  // Page owns `module` in the URL; Plan has no private query keys
  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState<PlanGoal>({ ...EMPTY_PLAN_GOAL });
  const [preferences, setPreferences] = useState<PlanPreferences>({
    ...EMPTY_PLAN_PREFERENCES,
    trainingDays: [],
  });
  const [plan, setPlan] = useState<StructuredTrainingPlan | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [busy, setBusy] = useState<PlanBusy>("idle");
  const [error, setError] = useState<string | null>(null);
  const [unsavedPlan, setUnsavedPlan] = useState(false);
  /** True after a structured plan has been written to SQLite at least once */
  const [planPersisted, setPlanPersisted] = useState(false);
  /** Planned dates with a linked recorded activity (for next-workout logic) */
  const [completedPlanDates, setCompletedPlanDates] = useState<string[]>([]);
  // Goal editor state lives here because the initial load may open it
  const [editingGoal, setEditingGoal] = useState(false);
  /** Event id chosen in the goal picker (from the Events module) */
  const [draftEventId, setDraftEventId] = useState<number | null>(null);

  /** Always point at the latest draft so Save persists the refreshed plan */
  const planRef = useRef<StructuredTrainingPlan | null>(null);
  const modelRef = useRef<string | null>(null);

  /** Apply a full API payload into local UI state */
  function applyApiState(
    data: PlanApiState,
    options?: ApplyPlanApiStateOptions,
  ) {
    setGoal(data.goal);
    setPreferences(data.preferences);
    if (!options?.preserveLocalPlan) {
      setPlan(data.plan);
      setModel(data.model);
    }
    setUpdatedAt(data.updatedAt);
    // Only replace when the endpoint includes completion data (GET /api/plan)
    if (data.completedPlanDates) {
      setCompletedPlanDates(data.completedPlanDates);
    }
    setUnsavedPlan(options?.markUnsaved ?? false);
    if (options?.markPersisted != null) {
      setPlanPersisted(options.markPersisted);
    } else if (!options?.markUnsaved && data.plan) {
      // A non-draft payload that includes a plan came from storage
      setPlanPersisted(true);
    }
  }

  // Load plan when the tab is visible; skip work while inactive
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function loadPlan() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/plan");
        const data = (await response.json()) as PlanApiState;
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load training plan");
        }
        if (cancelled) return;
        applyApiState(data, { markPersisted: data.plan != null });
        // Open goal editor when nothing is linked yet so the picker is obvious
        if (!isPlanGoalReady(data.goal)) {
          setEditingGoal(true);
          setDraftEventId(data.goal.eventId);
        }
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load plan");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadPlan();
    return () => {
      cancelled = true;
    };
  }, [active]);

  // Keep refs aligned with state for save-after-refresh
  useEffect(() => {
    planRef.current = plan;
    modelRef.current = model;
  }, [plan, model]);

  // Local today so the phase list can highlight the active window
  const today = toLocalDateString(new Date());

  // Compact timeline / race / next-workout strip near the top (issue #10)
  const overview = useMemo(() => {
    if (!plan) return null;
    return buildPlanOverview({
      phases: plan.phases,
      upcomingDays: plan.upcomingDays,
      eventDate: goal.eventDate,
      today,
      completedPlanDates,
    });
  }, [plan, goal.eventDate, today, completedPlanDates]);

  return {
    loading,
    goal,
    preferences,
    plan,
    model,
    updatedAt,
    busy,
    setBusy,
    error,
    setError,
    unsavedPlan,
    planPersisted,
    completedPlanDates,
    editingGoal,
    setEditingGoal,
    draftEventId,
    setDraftEventId,
    planRef,
    modelRef,
    applyApiState,
    today,
    overview,
  };
}

/** Return shape of `usePlan`, passed into `usePlanActions` */
export type UsePlanResult = ReturnType<typeof usePlan>;
