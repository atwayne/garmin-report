"use client";

import { useEffect, useState } from "react";
import type { RaceEvent } from "@/lib/eventTypes";
import { toLocalDateString } from "@/lib/format";
import {
  buildIcalendar,
  downloadIcs,
  planDayIcsFilename,
  planDayToIcalEvent,
} from "@/lib/icalendar";
import { isPlanRestDay } from "@/lib/planOverview";
import {
  buildPlanPreferencesDraft,
  DEFAULT_PLAN_REFRESH_OPTIONS,
  EMPTY_PLAN_PREFERENCES,
  type PlanDayWorkout,
  type PlanMessage,
  type PlanPreferences,
  type PlanRefreshContextOptions,
} from "@/lib/planTypes";
import type { PlanApiState, UsePlanResult } from "@/components/plan/usePlan";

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

/**
 * Plan mutations and the UI state that drives them: goal/prefs saves,
 * build/refine, refresh, save plan, .ics export, and settings/goal editing.
 */
export function usePlanActions(planState: UsePlanResult, active: boolean) {
  const {
    goal,
    preferences,
    plan,
    model,
    unsavedPlan,
    completedPlanDates,
    editingGoal,
    setEditingGoal,
    draftEventId,
    setDraftEventId,
    setBusy,
    setError,
    planRef,
    modelRef,
    applyApiState,
  } = planState;

  const [chatInput, setChatInput] = useState("");
  /** Coach reply for this visit only; a reload does not restore it */
  const [feedbackReply, setFeedbackReply] = useState<string | null>(null);
  /** Race calendar for the plan-goal selector */
  const [events, setEvents] = useState<RaceEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draftPrefs, setDraftPrefs] = useState<PlanPreferences>({
    ...EMPTY_PLAN_PREFERENCES,
    trainingDays: [],
  });
  /** Optional Garmin history toggles for a light 7-day refresh */
  const [refreshOptions, setRefreshOptions] = useState<PlanRefreshContextOptions>({
    ...DEFAULT_PLAN_REFRESH_OPTIONS,
  });
  /** Stable iCalendar UID namespace (loaded lazily on first .ics export) */
  const [calendarUidNamespace, setCalendarUidNamespace] = useState<string | null>(
    null,
  );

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
    // setError is a stable state setter, so it never retriggers the load
  }, [active, editingGoal, setError]);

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

  function closeSettings() {
    setSettingsOpen(false);
  }

  function startEditGoal() {
    setDraftEventId(goal.eventId);
    setEditingGoal(true);
  }

  function cancelEditGoal() {
    setEditingGoal(false);
  }

  return {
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
  };
}
