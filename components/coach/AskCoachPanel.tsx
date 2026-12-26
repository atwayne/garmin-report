"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type SetStateAction,
} from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import type { CoachChatMessage } from "@/lib/coachChatTypes";
import { fetchJson, useApiResource } from "@/lib/clientApi";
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

/** GET /api/coach/message payload */
type CoachChatResponse = {
  messages?: CoachChatMessage[];
  memories?: CoachMemoryView[];
  error?: string;
};

/** POST /api/coach/message payload */
type CoachSendResponse = CoachChatResponse & {
  reply?: string;
  model?: string;
};

/**
 * Ask Coach leaf: chat-window conversation with the tool-using coach.
 * Tool-loop steps stay in the transcript so lookups are visible after reload.
 */
export function AskCoachPanel({
  active,
  setMemories,
  error,
  setError,
}: AskCoachPanelProps) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(
    null,
  );
  const [threadOverride, setThreadOverride] = useState<{
    /** GET payload that was current when this send completed */
    loadedFrom: CoachChatResponse | null;
    messages: CoachChatMessage[];
  } | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  /** Whether new layout should keep the newest turn in view */
  const stickToBottomRef = useRef(true);
  /** Lookup expand/collapse must not trigger the stick-to-bottom resize scroll */
  const skipResizeScrollRef = useRef(false);

  // Load the stored thread when the Ask Coach leaf is visible
  const {
    data: chatData,
    loading: chatLoading,
    error: chatLoadError,
  } = useApiResource<CoachChatResponse>("/api/coach/message", [active], {
    enabled: active,
  });

  // Prefer the thread returned by the latest send until a newer GET arrives
  const messages = useMemo(() => {
    if (threadOverride && threadOverride.loadedFrom === chatData) {
      return threadOverride.messages;
    }
    return chatData?.messages ?? [];
  }, [threadOverride, chatData]);

  // Track whether the athlete is reading older turns or following the latest one
  useEffect(() => {
    const node = transcriptRef.current;
    if (!node) return;

    const onScroll = () => {
      stickToBottomRef.current = isTranscriptNearBottom(node);
    };
    node.addEventListener("scroll", onScroll);
    return () => node.removeEventListener("scroll", onScroll);
  }, [chatLoading]);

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
  }, [messages, pendingUserMessage, sending, chatLoading]);

  /** Ignore the next resize scroll caused by opening or closing a lookup */
  function handleTranscriptToggle() {
    skipResizeScrollRef.current = true;
    window.setTimeout(() => {
      skipResizeScrollRef.current = false;
    }, 80);
  }

  /** Submit the athlete message and refresh the memory list + thread */
  async function handleSend() {
    const trimmed = message.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setPendingUserMessage(trimmed);
    setError(null);
    setMessage("");
    try {
      const data = await fetchJson<CoachSendResponse>("/api/coach/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      setThreadOverride({
        loadedFrom: chatData,
        messages: data.messages ?? [],
      });
      setMemories(data.memories ?? []);
    } catch (err) {
      // Restore the draft so the athlete can retry after a failed send
      setMessage(trimmed);
      setError(
        err instanceof Error ? err.message : "Failed to send coach message",
      );
    } finally {
      setPendingUserMessage(null);
      setSending(false);
    }
  }

  /** Enter sends; Shift+Enter keeps a newline in the composer */
  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }
    event.preventDefault();
    void handleSend();
  }

  return (
    <div className="coach-chat">
      <div className="coach-module__header">
        <div>
          <h2 className="coach-module__title">Ask Coach</h2>
          <p className="coach-module__copy muted">
            Chat about training, recovery, or goals. Lookups show up in the
            conversation as the coach reads your workouts, health, and plan.
          </p>
        </div>
      </div>

      <AsyncStatus
        error={error ?? chatLoadError}
        errorClassName="coach-module__error"
      />

      <div
        className="coach-chat__transcript"
        ref={transcriptRef}
        onToggle={handleTranscriptToggle}
      >
        {chatLoading && messages.length === 0 && !pendingUserMessage ? (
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
          void handleSend();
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
          disabled={sending}
          onChange={(event) => setMessage(event.target.value)}
          onKeyDown={handleComposerKeyDown}
        />
        <button
          type="submit"
          className="btn btn--active coach-chat__send"
          disabled={sending || message.trim().length === 0}
        >
          {sending ? "Sending…" : "Send"}
        </button>
      </form>
    </div>
  );
}

/** Whether the transcript is close enough to the latest turn to keep following it */
function isTranscriptNearBottom(node: HTMLDivElement): boolean {
  return node.scrollHeight - node.scrollTop - node.clientHeight < 48;
}
