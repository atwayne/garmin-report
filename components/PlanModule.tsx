"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatEventDistanceKm,
  formatEventSummary,
  type RaceEvent,
} from "@/lib/eventTypes";
import { toLocalDateString } from "@/lib/format";
import type { RecentWorkoutSummary } from "@/lib/formatRecentWorkouts";
import type { HomeModuleId } from "@/lib/homeModule";
import {
  buildIcalendar,
  downloadIcs,
  planDayIcsFilename,
  planDayToIcalEvent,
} from "@/lib/icalendar";
import { buildPlanOverview, isPlanRestDay } from "@/lib/planOverview";
import {
  DEFAULT_PLAN_REFRESH_OPTIONS,
  EMPTY_PLAN_GOAL,
  EMPTY_PLAN_PREFERENCES,
  WEEKDAYS,
  WEEKDAY_LABELS,
  isPlanGoalReady,
  isPlanPreferencesReady,
  isPlanReadyToBuild,
  type PlanDayWorkout,
  type PlanGoal,
  type PlanMessage,
  type PlanPhase,
  type PlanPreferences,
  type PlanRefreshContextOptions,
  type StructuredTrainingPlan,
  type Weekday,
} from "@/lib/planTypes";

type PlanModuleProps = {
  /** Active home module — used to gate URL sync */
  homeModule: HomeModuleId;
};

/** GET /api/plan/completed payload */
type CompletedActivitiesApi = {
  from: string;
  to: string;
  activities: RecentWorkoutSummary[];
  error?: string;
};

/** One calendar day bucket for the completed-activities list */
type CompletedDayGroup = {
  date: string;
  dayOfWeek: string;
  activities: RecentWorkoutSummary[];
};

/** Local weekday label for a YYYY-MM-DD calendar date */
function weekdayLabelForDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  if (!year || !month || !day) return "";
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "long",
  });
}

/**
 * Group recent workout summaries by calendar date (newest first).
 * Multiple activities on the same day stay in start-time order from the API.
 */
function groupCompletedByDate(
  activities: RecentWorkoutSummary[],
): CompletedDayGroup[] {
  const groups: CompletedDayGroup[] = [];
  const indexByDate = new Map<string, number>();

  for (const activity of activities) {
    const date = activity.calendarDate ?? "unknown-date";
    const existing = indexByDate.get(date);
    if (existing != null) {
      groups[existing].activities.push(activity);
      continue;
    }
    indexByDate.set(date, groups.length);
    groups.push({
      date,
      dayOfWeek: date === "unknown-date" ? "" : weekdayLabelForDate(date),
      activities: [activity],
    });
  }

  return groups;
}

/**
 * True when today's local calendar date falls inside the phase window
 * (inclusive YYYY-MM-DD bounds; lexicographic compare is safe for ISO dates).
 */
function isCurrentPhase(phase: PlanPhase, today: string): boolean {
  return phase.startDate <= today && today <= phase.endDate;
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

/** Prefer a readable local timestamp when the saved ISO string parses */
function formatSavedAt(savedAt: string): string {
  const date = new Date(savedAt);
  if (Number.isNaN(date.getTime())) return savedAt;
  return date.toLocaleString();
}

/** Toggle a weekday in the training-days checklist */
function toggleTrainingDay(
  days: Weekday[],
  day: Weekday,
  checked: boolean,
): Weekday[] {
  if (checked) {
    return WEEKDAYS.filter((weekday) => days.includes(weekday) || weekday === day);
  }
  return days.filter((weekday) => weekday !== day);
}

/** How many upcoming days stay visible before the expand control */
const UPCOMING_DAYS_COLLAPSED = 4;

/** Calendar / .ics export glyph (matches Events module) */
function ExportIcsIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="3"
        y="5"
        width="18"
        height="16"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M3 10h18M8 3v4M16 3v4"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Coach / training plan module: goal bar, preferences popup, chat refine,
 * and structured plan display backed by SQLite + DeepSeek.
 */
export function PlanModule({ homeModule }: PlanModuleProps) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [goal, setGoal] = useState<PlanGoal>({ ...EMPTY_PLAN_GOAL });
  const [preferences, setPreferences] = useState<PlanPreferences>({
    ...EMPTY_PLAN_PREFERENCES,
    trainingDays: [],
  });
  const [plan, setPlan] = useState<StructuredTrainingPlan | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [messages, setMessages] = useState<PlanMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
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

  // Keep module=plan in the address bar while Plan is the active tab
  useEffect(() => {
    if (homeModule !== "plan") return;
    router.replace("/?module=plan", { scroll: false });
  }, [homeModule, router]);
  const [error, setError] = useState<string | null>(null);
  const [unsavedPlan, setUnsavedPlan] = useState(false);
  /** True after a structured plan has been written to SQLite at least once */
  const [planPersisted, setPlanPersisted] = useState(false);
  /** Optional Garmin history toggles for a light 7-day refresh */
  const [refreshOptions, setRefreshOptions] = useState<PlanRefreshContextOptions>({
    ...DEFAULT_PLAN_REFRESH_OPTIONS,
  });
  /** Running activities from the last three local calendar days */
  const [completedActivities, setCompletedActivities] = useState<
    RecentWorkoutSummary[]
  >([]);
  const [completedRange, setCompletedRange] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [completedLoading, setCompletedLoading] = useState(true);
  const [completedError, setCompletedError] = useState<string | null>(null);
  /** Upcoming week list starts folded to four days; expand reveals the rest */
  const [upcomingDaysExpanded, setUpcomingDaysExpanded] = useState(false);
  /** Planned dates with a linked recorded activity (for next-workout logic) */
  const [completedPlanDates, setCompletedPlanDates] = useState<string[]>([]);
  /** Stable iCalendar UID namespace (loaded lazily on first .ics export) */
  const [calendarUidNamespace, setCalendarUidNamespace] = useState<string | null>(
    null,
  );

  const settingsTitleId = useId();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const settingsCloseRef = useRef<HTMLButtonElement>(null);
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
    setMessages(data.messages ?? []);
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

  // Load any existing plan from SQLite on mount
  useEffect(() => {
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
  }, []);

  // Refresh the Events list whenever the goal picker opens
  useEffect(() => {
    if (!editingGoal) return;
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
  }, [editingGoal]);

  // Load last-three-days completed runs for the completed activities section
  useEffect(() => {
    let cancelled = false;

    async function loadCompleted() {
      setCompletedLoading(true);
      setCompletedError(null);
      try {
        const response = await fetch("/api/plan/completed");
        const data = (await response.json()) as CompletedActivitiesApi;
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load completed activities");
        }
        if (cancelled) return;
        setCompletedActivities(data.activities ?? []);
        setCompletedRange({ from: data.from, to: data.to });
      } catch (err) {
        if (cancelled) return;
        setCompletedError(
          err instanceof Error
            ? err.message
            : "Failed to load completed activities",
        );
      } finally {
        if (!cancelled) setCompletedLoading(false);
      }
    }

    void loadCompleted();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep refs aligned with state for save-after-refresh
  useEffect(() => {
    planRef.current = plan;
    modelRef.current = model;
  }, [plan, model]);

  // Keep the chat scroller pinned to the latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, busy]);

  // Escape closes the settings popup and locks body scroll while open
  useEffect(() => {
    if (!settingsOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };

    window.addEventListener("keydown", onKeyDown);
    settingsCloseRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [settingsOpen]);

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
    // Copy saved prefs into the draft; fall back to defaults for missing fields
    setDraftPrefs({
      ...EMPTY_PLAN_PREFERENCES,
      ...preferences,
      trainingDays: [...preferences.trainingDays],
      agentInstruction:
        preferences.agentInstruction?.trim() ||
        EMPTY_PLAN_PREFERENCES.agentInstruction,
    });
    setSettingsOpen(true);
  }

  function startEditGoal() {
    setDraftEventId(goal.eventId);
    setEditingGoal(true);
  }

  const readyToBuild = isPlanReadyToBuild(goal, preferences);
  const building = busy === "building";
  const refreshing = busy === "refreshing";
  const planBusy = building || refreshing;
  const prefsDraftReady = isPlanPreferencesReady(draftPrefs);
  const goalDraftReady = draftEventId != null;
  // Local today so the phase list can highlight the active window
  const today = toLocalDateString(new Date());
  const completedGroups = groupCompletedByDate(completedActivities);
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
        <div>
          <h2 className="plan-module__title">Plan</h2>
          <p className="plan-module__copy muted">
            Pick a race from Events, set preferences, then build a structured
            coach plan you can refine with feedback.
          </p>
        </div>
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

      {/* Linked race goal: select an event from the Events module */}
      <div className="plan-goal">
        {editingGoal ? (
          <div className="plan-goal__edit plan-goal__edit--select">
            <label className="plan-goal__select-label">
              <span className="plan-goal__prefix">Training for</span>
              <select
                className="plan-goal__input plan-goal__input--select"
                value={draftEventId ?? ""}
                disabled={eventsLoading || busy !== "idle"}
                aria-label="Target race event"
                onChange={(event) => {
                  const value = event.target.value;
                  setDraftEventId(value ? Number(value) : null);
                }}
              >
                <option value="">
                  {eventsLoading
                    ? "Loading events…"
                    : events.length === 0
                      ? "No events yet — add one in Events"
                      : "Select a race event…"}
                </option>
                {events.map((event) => (
                  <option key={event.id} value={event.id}>
                    {formatEventSummary(event)}
                  </option>
                ))}
              </select>
            </label>
            {selectedDraftEvent ? (
              <p className="plan-goal__preview muted">
                {selectedDraftEvent.eventDate}
                {" · "}
                {formatEventDistanceKm(selectedDraftEvent.distanceKm)}
                {" · "}
                {selectedDraftEvent.goalType === "time" &&
                selectedDraftEvent.targetTime
                  ? `target ${selectedDraftEvent.targetTime}`
                  : "finish"}
              </p>
            ) : null}
            <div className="plan-goal__actions">
              <button
                type="button"
                className="btn btn--active"
                disabled={busy !== "idle" || !goalDraftReady}
                onClick={() => void handleSaveGoal()}
              >
                {busy === "saving-goal" ? "Saving…" : "Save"}
              </button>
              {isPlanGoalReady(goal) ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy !== "idle"}
                  onClick={() => setEditingGoal(false)}
                >
                  Cancel
                </button>
              ) : null}
            </div>
            {events.length === 0 && !eventsLoading ? (
              <p className="plan-goal__hint muted">
                Create a race in the Events tab, then select it here as your
                plan target.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="plan-goal__view">
            <p className="plan-goal__line">
              Training for <strong>{goal.eventName}</strong>
              {goal.distanceKm != null ? (
                <>
                  {" "}
                  <strong>({formatEventDistanceKm(goal.distanceKm)})</strong>
                </>
              ) : null}{" "}
              on <strong>{goal.eventDate}</strong>
              {goal.goalType === "finish" || !goal.targetTime.trim() ? (
                <>
                  , goal <strong>finish</strong>
                </>
              ) : (
                <>
                  , target <strong>{goal.targetTime}</strong>
                </>
              )}
            </p>
            <button
              type="button"
              className="btn"
              onClick={startEditGoal}
              disabled={busy !== "idle"}
            >
              Change event
            </button>
          </div>
        )}
      </div>

      {error ? <p className="error plan-module__error">{error}</p> : null}

      {/* Compact training overview: dates, progress, race countdown, next workout */}
      {overview ? (
        <div className="plan-overview" aria-label="Training overview">
          <div className="plan-overview__grid">
            <div className="plan-overview__item">
              <span className="plan-overview__label">Plan</span>
              <span className="plan-overview__value plan-overview__value--inline">
                {overview.startDate}
                <span className="plan-overview__sep">→</span>
                {overview.endDate}
              </span>
            </div>
            <div className="plan-overview__item">
              <span className="plan-overview__label">Progress</span>
              <span className="plan-overview__value">
                {overview.progressLabel}
              </span>
            </div>
            {overview.raceCountdownLabel ? (
              <div className="plan-overview__item">
                <span className="plan-overview__label">Race</span>
                <span className="plan-overview__value">
                  {overview.raceCountdownLabel}
                </span>
              </div>
            ) : null}
            <div className="plan-overview__item plan-overview__item--next">
              <span className="plan-overview__label">Next</span>
              {overview.nextWorkout ? (
                <span className="plan-overview__value plan-overview__value--stack">
                  <span className="plan-overview__next-title">
                    {overview.nextWorkout.title}
                  </span>
                  <span className="plan-overview__next-meta muted">
                    {overview.nextWorkout.date === today
                      ? "Today"
                      : overview.nextWorkout.date}
                    {overview.nextWorkout.distanceKm != null
                      ? ` · ${overview.nextWorkout.distanceKm} km`
                      : ""}
                    {` · ${overview.nextWorkout.type}`}
                  </span>
                </span>
              ) : (
                <span className="plan-overview__value muted">
                  No upcoming workout
                </span>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Structured plan output */}
      {plan ? (
        <div className="plan-result">
          <div className="plan-result__meta muted">
            {unsavedPlan ? "Unsaved plan" : "Saved plan"}
            {model ? ` · via ${model}` : ""}
            {!unsavedPlan && updatedAt ? ` · ${formatSavedAt(updatedAt)}` : ""}
          </div>

          {/* Recent recorded runs: last three days, multiple per day allowed */}
          <div className="plan-result__section plan-completed">
            <h3 className="plan-result__heading">Completed activities</h3>
            {completedRange ? (
              <p className="plan-completed__range muted">
                {completedRange.from} → {completedRange.to}
              </p>
            ) : null}
            {completedLoading ? (
              <p className="muted">Loading recent activities…</p>
            ) : completedError ? (
              <p className="error">{completedError}</p>
            ) : completedGroups.length === 0 ? (
              <p className="muted">
                No recorded running workouts in the last three days.
              </p>
            ) : (
              <ul className="plan-completed__days">
                {completedGroups.map((group) => (
                  <li key={group.date} className="plan-completed__day">
                    <div className="plan-completed__when">
                      <span className="plan-completed__date">{group.date}</span>
                      {group.dayOfWeek ? (
                        <span className="plan-completed__dow muted">
                          {group.dayOfWeek}
                        </span>
                      ) : null}
                      {group.date === today ? (
                        <span className="plan-days__today-badge">Today</span>
                      ) : null}
                      {group.activities.length > 1 ? (
                        <span className="plan-completed__count muted">
                          {group.activities.length} activities
                        </span>
                      ) : null}
                    </div>
                    <ul className="plan-completed__activities">
                      {group.activities.map((activity) => (
                        <li
                          key={activity.activityId}
                          className="plan-completed__activity"
                        >
                          <div className="plan-completed__name">
                            {activity.activityName}
                          </div>
                          <div className="plan-completed__detail">
                            {activity.detail}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {plan.summary ? (
            <p className="plan-result__summary">{plan.summary}</p>
          ) : null}

          {/* Phases + near-term week side by side on wider viewports */}
          <div className="plan-result__columns">
            <div className="plan-result__section">
              <h3 className="plan-result__heading">Phases</h3>
              <ul className="plan-phases">
                {plan.phases.map((phase) => {
                  const current = isCurrentPhase(phase, today);
                  return (
                    <li
                      key={`${phase.name}-${phase.startDate}`}
                      className={
                        current
                          ? "plan-phases__item plan-phases__item--current"
                          : "plan-phases__item"
                      }
                      aria-current={current ? "true" : undefined}
                    >
                      <div className="plan-phases__name-row">
                        <div className="plan-phases__name">{phase.name}</div>
                        {current ? (
                          <span className="plan-phases__current-badge">Current</span>
                        ) : null}
                      </div>
                      <div className="plan-phases__dates muted">
                        {phase.startDate} → {phase.endDate}
                      </div>
                      {phase.focus ? (
                        <div className="plan-phases__focus">{phase.focus}</div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="plan-result__section">
              {/* Heading + quick refresh (same action as bottom “Refresh upcoming 7 days”) */}
              <div className="plan-result__heading-row">
                <h3 className="plan-result__heading">Upcoming days</h3>
                <div className="plan-result__heading-actions">
                  <button
                    type="button"
                    className="plan-days__refresh"
                    disabled={busy !== "idle" || !readyToBuild}
                    aria-label={
                      refreshing
                        ? "Refreshing upcoming days"
                        : "Refresh upcoming 7 days"
                    }
                    title="Refresh upcoming 7 days"
                    onClick={() => void handleRefreshUpcoming()}
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      aria-hidden="true"
                      className={
                        refreshing
                          ? "plan-days__refresh-icon plan-days__refresh-icon--spin"
                          : "plan-days__refresh-icon"
                      }
                    >
                      <path
                        d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </button>
                </div>
              </div>
              <ul className="plan-days">
                {(upcomingDaysExpanded
                  ? plan.upcomingDays
                  : plan.upcomingDays.slice(0, UPCOMING_DAYS_COLLAPSED)
                ).map((day) => {
                  const isToday = day.date === today;
                  const dayCompleted = completedPlanDates.includes(day.date);
                  const canExportIcs =
                    !isPlanRestDay(day) && !dayCompleted;
                  return (
                    <li
                      key={day.date}
                      className={
                        isToday
                          ? "plan-days__item plan-days__item--today"
                          : "plan-days__item"
                      }
                      aria-current={isToday ? "date" : undefined}
                    >
                      <div className="plan-days__when">
                        <span className="plan-days__date">{day.date}</span>
                        <span className="plan-days__dow muted">{day.dayOfWeek}</span>
                        {isToday ? (
                          <span className="plan-days__today-badge">Today</span>
                        ) : null}
                        <span className={`plan-days__type plan-days__type--${day.type.toLowerCase()}`}>
                          {day.type}
                        </span>
                        <button
                          type="button"
                          className="plan-days__export"
                          disabled={busy !== "idle" || !canExportIcs}
                          title={
                            isPlanRestDay(day)
                              ? "Rest days are not exported"
                              : dayCompleted
                                ? "Completed workouts are not exported"
                                : "Export this workout as .ics"
                          }
                          aria-label={`Export ${day.title || day.type} on ${day.date} to iCalendar`}
                          onClick={() => void handleExportPlanDayIcs(day)}
                        >
                          <ExportIcsIcon />
                        </button>
                      </div>
                      <div className="plan-days__title">{day.title}</div>
                      <div className="plan-days__description">{day.description}</div>
                      {/* Distance only — omit the row when unset so empty days stay clean */}
                      {day.distanceKm != null ? (
                        <div className="plan-days__extra muted">
                          {day.distanceKm} km
                        </div>
                      ) : null}
                      {/* Coach purpose for this workout; skip when the LLM left notes null */}
                      {day.notes ? (
                        <div className="plan-days__notes muted">{day.notes}</div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {/* Fold/expand when the week has more days than the collapsed preview */}
              {plan.upcomingDays.length > UPCOMING_DAYS_COLLAPSED ? (
                <button
                  type="button"
                  className="plan-days__expand"
                  aria-expanded={upcomingDaysExpanded}
                  aria-label={
                    upcomingDaysExpanded
                      ? "Show fewer upcoming days"
                      : "Show all upcoming days"
                  }
                  title={
                    upcomingDaysExpanded
                      ? "Show fewer days"
                      : `Show ${plan.upcomingDays.length - UPCOMING_DAYS_COLLAPSED} more days`
                  }
                  onClick={() => setUpcomingDaysExpanded((prev) => !prev)}
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className={
                      upcomingDaysExpanded
                        ? "plan-days__expand-icon plan-days__expand-icon--up"
                        : "plan-days__expand-icon"
                    }
                  >
                    <path
                      d="M6 9l6 6 6-6"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <p className="muted plan-module__empty">
          {readyToBuild
            ? "Goal and preferences are ready — build a plan when you are set."
            : "Link a race from Events and open settings to choose training days, long-run day, and weekly mileage."}
        </p>
      )}

      {/* Chat / feedback + build controls */}
      <div className="plan-chat">
        {messages.length > 0 ? (
          <div className="plan-chat__history" aria-live="polite">
            {messages.map((message) => (
              <div
                key={message.id}
                className={`plan-chat__bubble plan-chat__bubble--${message.role}`}
              >
                <div className="plan-chat__role muted">
                  {message.role === "user" ? "You" : "Coach"}
                </div>
                <div className="plan-chat__content">{message.content}</div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>
        ) : null}

        <label className="plan-chat__label" htmlFor="plan-chat-input">
          Additional notes or feedback
        </label>
        <div className="plan-chat__composer">
          <textarea
            id="plan-chat-input"
            className="plan-chat__input"
            rows={3}
            placeholder={
              plan
                ? "e.g. Finished tomorrow's quality session early — ease the next hard day…"
                : "e.g. I prefer morning workouts and hate track sessions…"
            }
            value={chatInput}
            onChange={(event) => setChatInput(event.target.value)}
            disabled={planBusy}
          />
        </div>

        {/* Light week refresh: optional Garmin context without rewriting phases */}
        {plan ? (
          <fieldset className="plan-refresh">
            <legend className="plan-refresh__legend">
              Refresh upcoming 7 days
            </legend>
            <p className="plan-refresh__hint muted">
              Retune the near-term week from recent training without a big phase
              adjustment. Choose what Garmin history to send to the coach.
            </p>
            <div className="plan-refresh__options">
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={refreshOptions.includeWorkouts}
                  disabled={planBusy}
                  onChange={(event) =>
                    setRefreshOptions((prev) => ({
                      ...prev,
                      includeWorkouts: event.target.checked,
                    }))
                  }
                />
                Recorded workouts (last 7 days)
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={refreshOptions.includeSleep}
                  disabled={planBusy}
                  onChange={(event) =>
                    setRefreshOptions((prev) => ({
                      ...prev,
                      includeSleep: event.target.checked,
                    }))
                  }
                />
                Sleep data
              </label>
              <label className="filter-check">
                <input
                  type="checkbox"
                  checked={refreshOptions.includeHrv}
                  disabled={planBusy}
                  onChange={(event) =>
                    setRefreshOptions((prev) => ({
                      ...prev,
                      includeHrv: event.target.checked,
                    }))
                  }
                />
                HRV data
              </label>
            </div>
          </fieldset>
        ) : null}

        <div className="plan-chat__actions">
          {readyToBuild ? (
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle"}
              onClick={() => void handleBuildOrRefine()}
            >
              {building
                ? plan
                  ? "Refining…"
                  : "Building…"
                : plan
                  ? "Refine plan"
                  : "Build plan"}
            </button>
          ) : null}

          {readyToBuild && plan ? (
            <button
              type="button"
              className="btn"
              disabled={busy !== "idle"}
              onClick={() => void handleRefreshUpcoming()}
            >
              {refreshing ? "Refreshing…" : "Refresh upcoming 7 days"}
            </button>
          ) : null}

          {unsavedPlan && plan ? (
            <button
              type="button"
              className="btn btn--active"
              disabled={busy !== "idle"}
              onClick={() => void handleSavePlan()}
            >
              {busy === "saving-plan"
                ? "Saving…"
                : planPersisted
                  ? "Update plan in SQLite"
                  : "Save plan to SQLite"}
            </button>
          ) : null}

          {plan && !unsavedPlan ? (
            <span className="plan-chat__saved-badge">Saved in SQLite</span>
          ) : null}
        </div>

        {unsavedPlan && plan ? (
          <p className="plan-chat__save-hint muted">
            Review the refreshed week, then save to write it into SQLite.
          </p>
        ) : null}
      </div>

      {/* Preferences popup */}
      {settingsOpen ? (
        <div
          className="plan-settings-overlay"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
          }}
        >
          <div
            className="plan-settings"
            role="dialog"
            aria-modal="true"
            aria-labelledby={settingsTitleId}
          >
            <div className="plan-settings__header">
              <h3 id={settingsTitleId} className="plan-settings__title">
                Workout preferences
              </h3>
              <button
                ref={settingsCloseRef}
                type="button"
                className="plan-settings__close"
                onClick={() => setSettingsOpen(false)}
              >
                Close
              </button>
            </div>

            <div className="plan-settings__body">
              <fieldset className="plan-settings__fieldset">
                <legend className="plan-settings__legend">
                  Training days
                </legend>
                <p className="plan-settings__hint muted">
                  Checked days are workouts; unchecked days are rest.
                </p>
                <div className="plan-settings__days">
                  {WEEKDAYS.map((day) => {
                    const checked = draftPrefs.trainingDays.includes(day);
                    return (
                      <label key={day} className="filter-check">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            const nextDays = toggleTrainingDay(
                              draftPrefs.trainingDays,
                              day,
                              event.target.checked,
                            );
                            setDraftPrefs((prev) => ({
                              ...prev,
                              trainingDays: nextDays,
                              // Clear long-run day if it is no longer a training day
                              longRunDay:
                                prev.longRunDay &&
                                !nextDays.includes(prev.longRunDay)
                                  ? null
                                  : prev.longRunDay,
                            }));
                          }}
                        />
                        {WEEKDAY_LABELS[day]}
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <label className="plan-settings__field">
                <span>Long run day</span>
                <select
                  value={draftPrefs.longRunDay ?? ""}
                  onChange={(event) =>
                    setDraftPrefs((prev) => ({
                      ...prev,
                      longRunDay: (event.target.value || null) as Weekday | null,
                    }))
                  }
                >
                  <option value="">Select a day</option>
                  {draftPrefs.trainingDays.map((day) => (
                    <option key={day} value={day}>
                      {WEEKDAY_LABELS[day]}
                    </option>
                  ))}
                </select>
              </label>

              <div className="plan-settings__mileage">
                <label className="plan-settings__field">
                  <span>Weekly mileage min (km)</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    placeholder="90"
                    value={draftPrefs.weeklyMileageMinKm ?? ""}
                    onChange={(event) =>
                      setDraftPrefs((prev) => ({
                        ...prev,
                        weeklyMileageMinKm: event.target.value
                          ? Number(event.target.value)
                          : null,
                      }))
                    }
                  />
                </label>
                <label className="plan-settings__field">
                  <span>Weekly mileage max (km)</span>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    placeholder="100"
                    value={draftPrefs.weeklyMileageMaxKm ?? ""}
                    onChange={(event) =>
                      setDraftPrefs((prev) => ({
                        ...prev,
                        weeklyMileageMaxKm: event.target.value
                          ? Number(event.target.value)
                          : null,
                      }))
                    }
                  />
                </label>
              </div>

              {/* Free-form principles injected into the plan agent system prompt */}
              <label className="plan-settings__field plan-settings__field--instruction">
                <span>Agent instruction</span>
                <p className="plan-settings__hint muted">
                  Coaching principles for plan build and refresh. Leave blank to
                  restore the default.
                </p>
                <textarea
                  rows={12}
                  value={draftPrefs.agentInstruction}
                  onChange={(event) =>
                    setDraftPrefs((prev) => ({
                      ...prev,
                      agentInstruction: event.target.value,
                    }))
                  }
                />
              </label>
            </div>

            <div className="plan-settings__footer">
              <button
                type="button"
                className="btn btn--active"
                disabled={busy !== "idle" || !prefsDraftReady}
                onClick={() => void handleSavePreferences()}
              >
                {busy === "saving-prefs" ? "Saving…" : "Save preferences"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
