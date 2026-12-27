"use client";

import {
  useEffect,
  useRef,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { useAskCoachChat } from "@/lib/useAskCoachChat";
import { CoachChatSessions } from "./CoachChatSessions";
import { CoachChatThread } from "./CoachChatThread";
import type { CoachMemoryView } from "./coachTypes";

type AskCoachPanelProps = {
  /** When false, skip loading the stored chat thread */
  active: boolean;
  /** Shell-owned setter so replies can refresh the shared memory list */
  setMemories: Dispatch<SetStateAction<CoachMemoryView[]>>;
  /** Shared error message (load + action failures) */
  error: string | null;
  /** Shell-owned error setter */
  setError: (error: string | null) => void;
};

/**
 * Ask Coach leaf: chat-window conversation with the tool-using coach.
 * Tool-loop steps stay in the transcript so lookups are visible after reload.
 * Sessions live in a foldable list so the athlete can switch and continue.
 */
export function AskCoachPanel({
  active,
  setMemories,
  error,
  setError,
}: AskCoachPanelProps) {
  const {
    message,
    setMessage,
    sending,
    creatingSession,
    pendingUserMessage,
    selectedSessionId,
    sessionsOpen,
    sessions,
    messages,
    threadLoading,
    chatLoading,
    loadError,
    toggleSessions,
    selectSession,
    startNewSession,
    sendMessage,
  } = useAskCoachChat({ active, setMemories, setError });
  const transcriptRef = useRef<HTMLDivElement>(null);
  /** Whether new layout should keep the newest turn in view */
  const stickToBottomRef = useRef(true);
  /** Lookup expand/collapse must not trigger the stick-to-bottom resize scroll */
  const skipResizeScrollRef = useRef(false);

  // Track whether the athlete is reading older turns or following the latest one
  useEffect(() => {
    const node = transcriptRef.current;
    if (!node) return;

    const onScroll = () => {
      stickToBottomRef.current = isTranscriptNearBottom(node);
    };
    node.addEventListener("scroll", onScroll);
    return () => node.removeEventListener("scroll", onScroll);
  }, [chatLoading, selectedSessionId]);

  // Keep the newest turn in view, including after Markdown lays out
  useEffect(() => {
    const node = transcriptRef.current;
    if (!node) return;

    stickToBottomRef.current = true;
    const scrollToBottom = () => {
      node.scrollTop = node.scrollHeight;
    };
    scrollToBottom();

    const inner = node.firstElementChild;
    if (!inner) return;
    const observer = new ResizeObserver(() => {
      // Expanding a lookup grows the thread; leave the current reading position
      if (skipResizeScrollRef.current) return;
      if (!stickToBottomRef.current) return;
      scrollToBottom();
    });
    observer.observe(inner);
    return () => observer.disconnect();
  }, [messages, pendingUserMessage, sending, chatLoading, selectedSessionId]);

  /** Ignore the next resize scroll caused by opening or closing a lookup */
  function handleTranscriptToggle() {
    skipResizeScrollRef.current = true;
    window.setTimeout(() => {
      skipResizeScrollRef.current = false;
    }, 80);
  }

  /** Enter sends; Shift+Enter keeps a newline in the composer */
  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }
    event.preventDefault();
    void sendMessage();
  }

  return (
    <div className="coach-chat">
      <div className="coach-module__header coach-module__header--chat">
        <h2 className="coach-module__title">Ask Coach</h2>
      </div>

      <AsyncStatus
        error={error ?? loadError}
        errorClassName="coach-module__error"
      />

      <div className="coach-chat__workspace">
        <div className="coach-chat__main">
          <div
            className="coach-chat__transcript"
            ref={transcriptRef}
            onToggle={handleTranscriptToggle}
          >
            {threadLoading && messages.length === 0 && !pendingUserMessage ? (
              <AsyncStatus loading loadingText="Loading coach conversation…" />
            ) : (
              <CoachChatThread
                messages={messages}
                pendingUserMessage={pendingUserMessage}
                pending={sending}
              />
            )}
          </div>

          <form
            id="coach-tell-form"
            className="coach-chat__composer"
            onSubmit={(event) => {
              event.preventDefault();
              void sendMessage();
            }}
          >
            <textarea
              id="coach-tell-input"
              aria-label="Message the coach"
              // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
              suppressHydrationWarning
              className="plan-chat__input coach-chat__input"
              rows={2}
              placeholder="e.g. How was Tuesday’s intervals given last night’s sleep?"
              value={message}
              disabled={sending || selectedSessionId == null}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={handleComposerKeyDown}
            />
            <button
              type="submit"
              className="btn btn--active coach-chat__send"
              disabled={
                sending ||
                selectedSessionId == null ||
                message.trim().length === 0
              }
            >
              {sending ? "Sending…" : "Send"}
            </button>
          </form>
        </div>

        <CoachChatSessions
          sessions={sessions}
          selectedSessionId={selectedSessionId}
          open={sessionsOpen}
          disabled={sending || creatingSession}
          onToggle={toggleSessions}
          onSelect={selectSession}
          onNewSession={() => {
            void startNewSession();
          }}
        />
      </div>
    </div>
  );
}

/** Whether the transcript is close enough to the latest turn to keep following it */
function isTranscriptNearBottom(node: HTMLDivElement): boolean {
  return node.scrollHeight - node.scrollTop - node.clientHeight < 48;
}
