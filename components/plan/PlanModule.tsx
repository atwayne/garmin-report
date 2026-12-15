"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import type { RaceEvent } from "@/lib/eventTypes";
import { toLocalDateString } from "@/lib/format";
import {
  buildIcalendar,
  downloadIcs,
  planDayIcsFilename,
  planDayToIcalEvent,
} from "@/lib/icalendar";
import { buildPlanOverview, isPlanRestDay } from "@/lib/planOverview";
import {
  buildPlanPreferencesDraft,
  DEFAULT_PLAN_REFRESH_OPTIONS,
  EMPTY_PLAN_GOAL,
  EMPTY_PLAN_PREFERENCES,
  isPlanGoalReady,
  isPlanPreferencesReady,
  isPlanReadyToBuild,
  type PlanDayWorkout,
  type PlanGoal,
  type PlanMessage,
  type PlanPreferences,
  type PlanRefreshContextOptions,
  type StructuredTrainingPlan,
} from "@/lib/planTypes";
import { PlanChat } from "@/components/plan/PlanChat";
import { PlanGoalSection } from "@/components/plan/PlanGoalSection";
import { PlanOverviewCard, PlanResults } from "@/components/plan/PlanResults";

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
 * Coach acknowledgement for a feedback submit.
 * Empty notes do not replace the on-screen reply; a reload starts blank.
 */
function replyForSubmittedFeedback(
  submittedMessage: string,
  messages: PlanMessage[] | undefined,
): string | null {
  if (!submittedMessage) return null;
  for (let index = (messages?.length ?? 0) - 1; index >= 0; index -= 1) {
    const message = messages?.[index];
    if (message?.role === "assistant" && message.content.trim()) {
      return message.content;
    }
  }
  return null;
}

/** API payload shape for GET /api/plan */
type PlanApiState = {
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

/**
 * Coach / training plan module: feature coordinator for goal, results, chat,
 * and preferences — backed by SQLite + the configured LLM provider.
 */
export function PlanModule({ active }: PlanModuleProps) {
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
  const [chatInput, setChatInput] = useState("");
  /** Coach reply for this visit only; a reload does not restore it */
  const [feedbackReply, setFeedbackReply] = useState<string | null>(null);
  const [editingGoal, setEditingGoal] = useState(false);
  /** Event id chosen in the goal picker (from the Events module) */
  const [draftEventId, setDraftEventId] = useState<number | null>(null);
  /** Race calendar for the plan-goal selector */
  const [events, setEvents] = useState<RaceEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<PlanPreferences>({
    ...EMPTY_PLAN_PREFERENCES,
    trainingDays: [],
  });
  const [busy, setBusy] = useState<
    | "idle"
    | "saving-goal"
    | "saving-prefs"
    | "building"
    | "refreshing"
    | "saving-plan"
    | "exporting"
  >("idle");
  const [error, setError] = useState<string | null>(null);
  const [unsavedPlan, setUnsavedPlan] = useState(false);
  /** True after a structured plan has been written to SQLite at least once */
  const [planPersisted, setPlanPersisted] = useState(false);
  /** Optional Garmin history toggles for a light 7-day refresh */
  const [refreshOptions, setRefreshOptions] = useState<PlanRefreshContextOptions>({
    ...DEFAULT_PLAN_REFRESH_OPTIONS,
  });
  /** Upcoming week list starts folded to four days; expand reveals the rest */
  const [upcomingDaysExpanded, setUpcomingDaysExpanded] = useState(false);
  /** Planned dates with a linked recorded activity (for next-workout logic) */
  const [completedPlanDates, setCompletedPlanDates] = useState<string[]>([]);
  /** Stable iCalendar UID namespace (loaded lazily on first .ics export) */
  const [calendarUidNamespace, setCalendarUidNamespace] = useState<string | null>(
    null,
  );

  /** Always point at the latest draft so Save persists the refreshed plan */
  const planRef = useRef<StructuredTrainingPlan | null>(null);
  const modelRef = useRef<string | null>(null);

  /** Apply a full API payload into local UI state */
  function applyApiState(
    data: PlanApiState,
    options?: {
      markUnsaved?: boolean;
      markPersisted?: boolean;
      /** Keep the on-screen draft plan when goal/prefs saves return older JSON */
      preserveLocalPlan?: boolean;
    },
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

  // Refresh the Events list when the goal picker opens on the visible tab
  useEffect(() => {
    if (!active || !editingGoal) return;
    let cancelled = false;

    async function loadEvents() {
      setEventsLoading(true);
      try {
        const response = await fetch("/api/events");
        const data = (await response.json()) as {
          events?: RaceEvent[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load events");
        }
        if (cancelled) return;
        setEvents(data.events ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load events",
        );
      } finally {
        if (!cancelled) setEventsLoading(false);
      }
    }

    void loadEvents();
    return () => {
      cancelled = true;
    };
  }, [active, editingGoal]);

  // Keep refs aligned with state for save-after-refresh
  useEffect(() => {
    planRef.current = plan;
    modelRef.current = model;
  }, [plan, model]);

  async function handleSaveGoal() {
    if (draftEventId == null) return;
    setBusy("saving-goal");
    setError(null);
    try {
      const response = await fetch("/api/plan/goal", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eventId: draftEventId }),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save goal");
      }
      applyApiState(data, {
        markUnsaved: unsavedPlan,
        preserveLocalPlan: unsavedPlan,
      });
      setEditingGoal(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save goal");
    } finally {
      setBusy("idle");
    }
  }

  async function handleSavePreferences() {
    setBusy("saving-prefs");
    setError(null);
    try {
      const response = await fetch("/api/plan/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draftPrefs),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save preferences");
      }
      applyApiState(data, {
        markUnsaved: unsavedPlan,
        preserveLocalPlan: unsavedPlan,
      });
      setSettingsOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save preferences");
    } finally {
      setBusy("idle");
    }
  }

  async function handleBuildOrRefine() {
    setBusy("building");
    setError(null);
    const message = chatInput.trim();
    try {
      // Generate without writing plan_json so Save / Update stays explicit
      const response = await fetch("/api/plan/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message || undefined,
          save: false,
          mode: "build",
          // Prefer the on-screen draft when refining an unsaved plan
          plan: plan ?? undefined,
        }),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to build plan");
      }
      applyApiState(data, { markUnsaved: true });
      planRef.current = data.plan;
      modelRef.current = data.model;
      setChatInput("");
      // Show only this visit's coach line; stored plan_messages stay in SQLite
      const reply = replyForSubmittedFeedback(message, data.messages);
      if (reply) setFeedbackReply(reply);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to build plan");
    } finally {
      setBusy("idle");
    }
  }

  /** Resolve (and cache) the stable calendar UID namespace for .ics exports */
  async function ensureCalendarUidNamespace(): Promise<string> {
    if (calendarUidNamespace) return calendarUidNamespace;

    const today = toLocalDateString(new Date());
    const response = await fetch(
      `/api/plan/days?from=${encodeURIComponent(today)}&to=${encodeURIComponent(today)}`,
    );
    const data = (await response.json()) as {
      calendarUidNamespace?: string;
      error?: string;
    };
    if (!response.ok) {
      throw new Error(data.error ?? "Failed to prepare calendar export");
    }
    const namespace = data.calendarUidNamespace?.trim();
    if (!namespace) {
      throw new Error("Calendar export is not ready yet — reload and try again");
    }
    setCalendarUidNamespace(namespace);
    return namespace;
  }

  /** Download one upcoming planned workout as a standard .ics calendar file */
  async function handleExportPlanDayIcs(day: PlanDayWorkout) {
    setBusy("exporting");
    setError(null);
    try {
      const icalEvent = planDayToIcalEvent(day, {
        today: toLocalDateString(new Date()),
        completedDates: completedPlanDates,
      });
      if (!icalEvent) {
        throw new Error(
          isPlanRestDay(day)
            ? "Rest days are not exported to calendar"
            : completedPlanDates.includes(day.date)
              ? "Completed workouts are not exported to calendar"
              : "This plan day cannot be exported",
        );
      }

      const namespace = await ensureCalendarUidNamespace();
      const ics = buildIcalendar([icalEvent], namespace);
      if (!ics) {
        throw new Error("Failed to build calendar export");
      }
      downloadIcs(ics, planDayIcsFilename(day));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to export planned workout",
      );
    } finally {
      setBusy("idle");
    }
  }

  /**
   * Retune only the upcoming 7 days from recent recorded work / recovery,
   * keeping the saved phase structure intact.
   */
  async function handleRefreshUpcoming() {
    if (!plan) return;
    setBusy("refreshing");
    setError(null);
    const message = chatInput.trim();
    try {
      const response = await fetch("/api/plan/build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: message || undefined,
          save: false,
          mode: "refresh",
          // Keep phases from the current on-screen plan (saved or draft)
          plan,
          includeWorkouts: refreshOptions.includeWorkouts,
          includeSleep: refreshOptions.includeSleep,
          includeHrv: refreshOptions.includeHrv,
        }),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to refresh upcoming days");
      }
      applyApiState(data, { markUnsaved: true });
      // Keep refs current immediately so Save can persist this draft
      planRef.current = data.plan;
      modelRef.current = data.model;
      setChatInput("");
      const reply = replyForSubmittedFeedback(message, data.messages);
      if (reply) setFeedbackReply(reply);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to refresh upcoming days",
      );
    } finally {
      setBusy("idle");
    }
  }

  async function handleSavePlan() {
    // Prefer refs so a just-refreshed draft is what lands in SQLite
    const planToSave = planRef.current ?? plan;
    const modelToSave = modelRef.current ?? model;
    if (!planToSave) return;
    setBusy("saving-plan");
    setError(null);
    try {
      const response = await fetch("/api/plan", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planToSave, model: modelToSave }),
      });
      const data = (await response.json()) as PlanApiState;
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to save plan");
      }
      applyApiState(data, { markUnsaved: false, markPersisted: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save plan");
    } finally {
      setBusy("idle");
    }
  }

  function openSettings() {
    setDraftPrefs(buildPlanPreferencesDraft(preferences));
    setSettingsOpen(true);
  }

  function startEditGoal() {
    setDraftEventId(goal.eventId);
    setEditingGoal(true);
  }

  const readyToBuild = isPlanReadyToBuild(goal, preferences);
  const building = busy === "building";
  const refreshing = busy === "refreshing";
  const prefsDraftReady = isPlanPreferencesReady(draftPrefs);
  const goalDraftReady = draftEventId != null;
  // Local today so the phase list can highlight the active window
  const today = toLocalDateString(new Date());
  const selectedDraftEvent =
    draftEventId != null
      ? events.find((event) => event.id === draftEventId)
      : null;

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
          onCancelEdit={() => setEditingGoal(false)}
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
          onClose={() => setSettingsOpen(false)}
          onDraftPrefsChange={setDraftPrefs}
          onSave={() => void handleSavePreferences()}
        />
      ) : null}
    </section>
  );
}
