"use client";

import { ChevronIcon } from "@/components/ui/icons";
import { Markdown } from "@/components/ui/Markdown";
import {
  coachToolLabel,
  formatCoachToolArgs,
  parseCoachToolStep,
} from "@/lib/coachChatFormat";
import type { CoachChatMessage } from "@/lib/coachChatTypes";

/** Truncate long tool results so the chat thread stays scannable */
const TOOL_RESULT_PREVIEW_CHARS = 280;

type CoachChatThreadProps = {
  /** Chronological Ask Coach turns loaded from SQLite */
  messages: CoachChatMessage[];
  /** Optimistic athlete bubble shown while the agent is running */
  pendingUserMessage?: string | null;
  /** Whether the coach is currently looking things up */
  pending?: boolean;
};

/**
 * Ask Coach conversation: athlete turns stay in bubbles; coach replies and
 * loop steps sit on the transcript background. Mid-loop coach text stays
 * visible with the tool calls that followed it.
 */
export function CoachChatThread({
  messages,
  pendingUserMessage = null,
  pending = false,
}: CoachChatThreadProps) {
  const hasPending = Boolean(pendingUserMessage) || pending;
  if (messages.length === 0 && !hasPending) {
    return (
      <div className="coach-thread coach-thread--empty">
        <p className="coach-thread__empty muted">
          Ask about a workout, sleep, or the plan. The coach looks up your
          local data when the question needs it.
        </p>
      </div>
    );
  }

  return (
    <div className="coach-thread" aria-live="polite">
      {messages.map((turn) => (
        <CoachChatTurn key={turn.id} turn={turn} />
      ))}
      {pendingUserMessage ? (
        <article className="coach-thread__turn coach-thread__turn--athlete">
          <p className="coach-thread__speaker">You</p>
          <p className="coach-thread__athlete-text">{pendingUserMessage}</p>
        </article>
      ) : null}
      {pending ? (
        <p className="coach-thread__pending muted">
          Coach is looking things up…
        </p>
      ) : null}
    </div>
  );
}

/** One stored user, tool, or assistant row in the chat thread */
function CoachChatTurn({ turn }: { turn: CoachChatMessage }) {
  if (turn.role === "tool") {
    return <CoachToolTurn turn={turn} />;
  }

  const isCoach = turn.role === "assistant";
  return (
    <article
      className={`coach-thread__turn${
        isCoach ? " coach-thread__turn--coach" : " coach-thread__turn--athlete"
      }`}
    >
      {/* Athlete turns keep a You label; coach replies sit on the transcript */}
      {isCoach ? null : <p className="coach-thread__speaker">You</p>}
      {isCoach ? (
        <Markdown source={turn.content} className="coach-response__body" />
      ) : (
        <p className="coach-thread__athlete-text">{turn.content}</p>
      )}
    </article>
  );
}

/** Compact tool-loop step: lookup label first, result behind an expand control */
function CoachToolTurn({ turn }: { turn: CoachChatMessage }) {
  const payload = parseCoachToolStep(turn.content);
  const argsPreview = formatCoachToolArgs(payload.arguments);
  const result = payload.result.trim();
  const foldable = result.length > TOOL_RESULT_PREVIEW_CHARS;
  // Tool name plus compact argument chips, reused for folded and inline rows
  const label = (
    <>
      {coachToolLabel(turn.toolName)}
      {argsPreview ? (
        <span className="coach-thread__tool-args"> · {argsPreview}</span>
      ) : null}
    </>
  );

  return (
    <article className="coach-thread__turn coach-thread__turn--tool">
      {foldable ? (
        <details className="coach-thread__tool-result">
          {/* Whole lookup line toggles; the right arrow sits after the args */}
          <summary className="coach-thread__tool-label">
            {label}
            <ChevronIcon
              direction="right"
              size={14}
              className="coach-thread__tool-toggle"
            />
          </summary>
          <pre>{result}</pre>
        </details>
      ) : (
        <>
          <p className="coach-thread__tool-label">{label}</p>
          {result ? (
            <pre className="coach-thread__tool-preview">{result}</pre>
          ) : null}
        </>
      )}
    </article>
  );
}
