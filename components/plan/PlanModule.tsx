"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import {
  isPlanPreferencesReady,
  isPlanReadyToBuild,
} from "@/lib/planTypes";
import { PlanChat } from "@/components/plan/PlanChat";
import { PlanGoalSection } from "@/components/plan/PlanGoalSection";
import { PlanOverviewCard, PlanResults } from "@/components/plan/PlanResults";
import { usePlan } from "@/components/plan/usePlan";
import { usePlanActions } from "@/components/plan/usePlanActions";

/** Rarely opened overlay — load only when settings are opened */
const PlanSettingsDialog = dynamic(
  () =>
    import("@/components/plan/PlanSettingsDialog").then(
      (mod) => mod.PlanSettingsDialog,
    ),
  { loading: () => null },
);

type PlanModuleProps = {
  /** Whether Plan is the selected home tab (gates initial plan load) */
  active: boolean;
};

/**
 * Coach / training plan module: feature coordinator for goal, results, chat,
 * and preferences — backed by SQLite + the configured LLM provider.
 * State lives in `usePlan`; mutations live in `usePlanActions`.
 */
export function PlanModule({ active }: PlanModuleProps) {
  const planState = usePlan({ active });
  const actions = usePlanActions(planState, active);
  /** Upcoming week list starts folded to four days; expand reveals the rest */
  const [upcomingDaysExpanded, setUpcomingDaysExpanded] = useState(false);

  const {
    loading,
    goal,
    plan,
    model,
    updatedAt,
    busy,
    error,
    unsavedPlan,
    planPersisted,
    completedPlanDates,
    editingGoal,
    draftEventId,
    setDraftEventId,
    today,
    overview,
    preferences,
  } = planState;
  const {
    chatInput,
    setChatInput,
    feedbackReply,
    events,
    eventsLoading,
    settingsOpen,
    draftPrefs,
    setDraftPrefs,
    refreshOptions,
    setRefreshOptions,
    handleSaveGoal,
    handleSavePreferences,
    handleBuildOrRefine,
    handleExportPlanDayIcs,
    handleRefreshUpcoming,
    handleSavePlan,
    openSettings,
    closeSettings,
    startEditGoal,
    cancelEditGoal,
  } = actions;

  const readyToBuild = isPlanReadyToBuild(goal, preferences);
  const building = busy === "building";
  const refreshing = busy === "refreshing";
  const prefsDraftReady = isPlanPreferencesReady(draftPrefs);
  const goalDraftReady = draftEventId != null;
  const selectedDraftEvent =
    draftEventId != null
      ? events.find((event) => event.id === draftEventId)
      : null;

  if (loading) {
    return (
      <section
        className="panel plan-module"
        aria-labelledby="home-module-tab-plan"
      >
        <p className="muted">Loading training plan…</p>
      </section>
    );
  }

  return (
    <section
      className="panel plan-module"
      aria-labelledby="home-module-tab-plan"
    >
      <div className="plan-module__header">
        <h2 className="plan-module__title">Plan</h2>
        <button
          type="button"
          className="plan-module__settings-btn"
          aria-label="Workout preferences"
          title="Workout preferences"
          onClick={openSettings}
        >
          {/* Inline gear icon avoids an extra dependency */}
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
              stroke="currentColor"
              strokeWidth="1.75"
            />
            <path
              d="M19.4 13.5a7.8 7.8 0 0 0 .1-1.5 7.8 7.8 0 0 0-.1-1.5l2-1.6-1.9-3.3-2.4 1a7.4 7.4 0 0 0-2.6-1.5l-.4-2.6H9.9l-.4 2.6a7.4 7.4 0 0 0-2.6 1.5l-2.4-1-1.9 3.3 2 1.6a7.8 7.8 0 0 0-.1 1.5 7.8 7.8 0 0 0 .1 1.5l-2 1.6 1.9 3.3 2.4-1a7.4 7.4 0 0 0 2.6 1.5l.4 2.6h4.2l.4-2.6a7.4 7.4 0 0 0 2.6-1.5l2.4 1 1.9-3.3-2-1.6Z"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {/* Goal and overview share one row so the plan header stays short */}
      <div
        className={
          overview
            ? "plan-module__lead"
            : "plan-module__lead plan-module__lead--single"
        }
      >
        <PlanGoalSection
          editingGoal={editingGoal}
          goal={goal}
          events={events}
          eventsLoading={eventsLoading}
          draftEventId={draftEventId}
          selectedDraftEvent={selectedDraftEvent ?? null}
          busy={busy}
          goalDraftReady={goalDraftReady}
          onDraftEventIdChange={setDraftEventId}
          onSaveGoal={() => void handleSaveGoal()}
          onCancelEdit={cancelEditGoal}
          onStartEdit={startEditGoal}
        />
        {overview ? (
          <PlanOverviewCard overview={overview} today={today} />
        ) : null}
      </div>

      {error ? <p className="error plan-module__error">{error}</p> : null}

      <PlanResults
        plan={plan}
        today={today}
        unsavedPlan={unsavedPlan}
        model={model}
        updatedAt={updatedAt}
        completedPlanDates={completedPlanDates}
        upcomingDaysExpanded={upcomingDaysExpanded}
        readyToBuild={readyToBuild}
        busy={busy}
        refreshing={refreshing}
        eventName={goal.eventName}
        eventDate={goal.eventDate}
        onRefreshUpcoming={() => void handleRefreshUpcoming()}
        onExportPlanDayIcs={(day) => void handleExportPlanDayIcs(day)}
        onToggleUpcomingDaysExpanded={() =>
          setUpcomingDaysExpanded((prev) => !prev)
        }
      />

      <PlanChat
        feedbackReply={feedbackReply}
        chatInput={chatInput}
        plan={plan}
        refreshOptions={refreshOptions}
        readyToBuild={readyToBuild}
        busy={busy}
        building={building}
        refreshing={refreshing}
        unsavedPlan={unsavedPlan}
        planPersisted={planPersisted}
        onChatInputChange={setChatInput}
        onRefreshOptionsChange={setRefreshOptions}
        onBuildOrRefine={() => void handleBuildOrRefine()}
        onRefreshUpcoming={() => void handleRefreshUpcoming()}
        onSavePlan={() => void handleSavePlan()}
      />

      {/* Mount dialog only while open so its chunk loads on demand */}
      {settingsOpen ? (
        <PlanSettingsDialog
          open={settingsOpen}
          draftPrefs={draftPrefs}
          busy={busy}
          prefsDraftReady={prefsDraftReady}
          onClose={closeSettings}
          onDraftPrefsChange={setDraftPrefs}
          onSave={() => void handleSavePreferences()}
        />
      ) : null}
    </section>
  );
}
