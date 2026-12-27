"use client";

import { AddIcon, ChevronIcon } from "@/components/ui/icons";
import type { CoachChatSession } from "@/lib/coachChatTypes";

type CoachChatSessionsProps = {
  /** Newest-updated Ask Coach sessions */
  sessions: CoachChatSession[];
  /** Session currently shown in the chat window */
  selectedSessionId: number | null;
  /** Whether the list is expanded beside the transcript */
  open: boolean;
  /** Disable switching while a reply is in flight */
  disabled?: boolean;
  /** Fold or unfold the session list */
  onToggle: () => void;
  /** Open the selected conversation */
  onSelect: (sessionId: number) => void;
  /** Start or reuse a blank session */
  onNewSession: () => void;
};

/** Short local timestamp for a session row */
function formatSessionTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/**
 * Foldable Ask Coach session list on the right of the chat window.
 * New session sits above the list so a blank conversation is one click away.
 */
export function CoachChatSessions({
  sessions,
  selectedSessionId,
  open,
  disabled = false,
  onToggle,
  onSelect,
  onNewSession,
}: CoachChatSessionsProps) {
  // Empty drafts stay reachable from New session; listing them duplicates that control
  const listedSessions = sessions.filter((session) => session.messageCount > 0);

  return (
    <aside
      className={`coach-sessions${open ? "" : " coach-sessions--folded"}`}
      aria-label="Coach sessions"
    >
      <div className="coach-sessions__toolbar">
        <button
          type="button"
          className="events-module__icon-btn coach-sessions__fold"
          aria-expanded={open}
          aria-controls="coach-sessions-list"
          aria-label={open ? "Hide sessions" : "Show sessions"}
          onClick={onToggle}
        >
          <ChevronIcon direction={open ? "right" : "left"} size={16} />
        </button>
        {open ? (
          <p className="coach-sessions__heading">Sessions</p>
        ) : null}
      </div>

      <button
        type="button"
        className={
          open
            ? "btn coach-sessions__new"
            : "events-module__icon-btn events-module__icon-btn--primary coach-sessions__new-icon"
        }
        disabled={disabled}
        aria-label="New session"
        onClick={onNewSession}
      >
        <AddIcon size={16} />
        {open ? <span>New session</span> : null}
      </button>

      {open ? (
        <nav id="coach-sessions-list" className="coach-sessions__nav">
          {listedSessions.length === 0 ? (
            <p className="coach-sessions__empty muted">No sessions yet.</p>
          ) : (
            <ul className="coach-sessions__list">
              {listedSessions.map((session) => {
                const selected = session.id === selectedSessionId;
                return (
                  <li key={session.id}>
                    <button
                      type="button"
                      className={`coach-sessions__item${
                        selected ? " coach-sessions__item--selected" : ""
                      }`}
                      aria-current={selected ? "true" : undefined}
                      disabled={disabled}
                      onClick={() => onSelect(session.id)}
                    >
                      <span className="coach-sessions__title">
                        {session.title}
                      </span>
                      <span className="coach-sessions__meta muted">
                        {formatSessionTime(session.updatedAt)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>
      ) : null}
    </aside>
  );
}
