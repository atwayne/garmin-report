"use client";

import {
  useMemo,
  useState,
  useSyncExternalStore,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { CoachMemory } from "@/lib/coachMemoryTypes";
import {
  COACH_CHAT_SESSION_STORAGE_KEY,
  COACH_CHAT_SESSIONS_OPEN_STORAGE_KEY,
  parseCoachChatSessionId,
  type CoachChatMessage,
  type CoachChatSession,
} from "@/lib/coachChatTypes";
import { fetchJson, useApiResource } from "@/lib/clientApi";

/** Memory row returned by the Coach APIs */
type CoachMemoryView = CoachMemory & { expired?: boolean };

/** GET /api/coach/sessions payload */
type CoachSessionsResponse = {
  sessions?: CoachChatSession[];
  error?: string;
};

/** POST /api/coach/sessions payload */
type CoachSessionCreateResponse = CoachSessionsResponse & {
  session?: CoachChatSession;
};

/** GET /api/coach/message payload */
type CoachChatResponse = {
  sessionId?: number;
  session?: CoachChatSession;
  messages?: CoachChatMessage[];
  memories?: CoachMemoryView[];
  error?: string;
};

/** POST /api/coach/message payload */
type CoachSendResponse = CoachChatResponse & {
  reply?: string;
  model?: string;
  sessions?: CoachChatSession[];
};

/** Same-tab listeners for Ask Coach localStorage keys */
const coachChatStoreListeners = new Set<() => void>();

/** Notify Ask Coach hooks after a localStorage write in this tab */
function emitCoachChatStore(): void {
  for (const listener of coachChatStoreListeners) listener();
}

/** Subscribe to same-tab and cross-tab Ask Coach storage updates */
function subscribeCoachChatStore(listener: () => void): () => void {
  coachChatStoreListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    coachChatStoreListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** Read the last selected session id from localStorage */
function readStoredSessionId(): number | null {
  try {
    return parseCoachChatSessionId(
      window.localStorage.getItem(COACH_CHAT_SESSION_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

/** Persist the selected session so a reload continues the same conversation */
function writeStoredSessionId(sessionId: number): void {
  try {
    window.localStorage.setItem(
      COACH_CHAT_SESSION_STORAGE_KEY,
      String(sessionId),
    );
  } catch {
    // Private mode can block storage; the in-memory selection still works
  }
  emitCoachChatStore();
}

/** Read whether the session list is expanded; folded is the default */
function readStoredSessionsOpen(): boolean {
  try {
    return (
      window.localStorage.getItem(COACH_CHAT_SESSIONS_OPEN_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

/** Persist the folded/expanded session list */
function writeStoredSessionsOpen(open: boolean): void {
  try {
    window.localStorage.setItem(
      COACH_CHAT_SESSIONS_OPEN_STORAGE_KEY,
      open ? "1" : "0",
    );
  } catch {
    // Ignore storage failures; fold state still lives in React
  }
  emitCoachChatStore();
}

/** Server render keeps the session list folded until the athlete opens it */
function getSessionsOpenServerSnapshot(): boolean {
  return false;
}

/** Server render has no selected session until the list loads */
function getSelectedSessionServerSnapshot(): number | null {
  return null;
}

type UseAskCoachChatOptions = {
  /** When false, skip loading sessions and the selected thread */
  active: boolean;
  /** Shell-owned setter so replies can refresh the shared memory list */
  setMemories: Dispatch<SetStateAction<CoachMemoryView[]>>;
  /** Shell-owned error setter */
  setError: (error: string | null) => void;
};

/**
 * Ask Coach session + thread state: load, switch, start a blank chat, and send.
 */
export function useAskCoachChat({
  active,
  setMemories,
  setError,
}: UseAskCoachChatOptions) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(
    null,
  );
  const [sessionsOverride, setSessionsOverride] = useState<{
    /** GET payload that was current when this mutation completed */
    loadedFrom: CoachSessionsResponse | null;
    sessions: CoachChatSession[];
  } | null>(null);
  const [threadOverride, setThreadOverride] = useState<{
    /** GET payload that was current when this send completed */
    loadedFrom: CoachChatResponse | null;
    sessionId: number;
    messages: CoachChatMessage[];
  } | null>(null);

  const storedSessionId = useSyncExternalStore(
    subscribeCoachChatStore,
    readStoredSessionId,
    getSelectedSessionServerSnapshot,
  );
  const sessionsOpen = useSyncExternalStore(
    subscribeCoachChatStore,
    readStoredSessionsOpen,
    getSessionsOpenServerSnapshot,
  );

  // Load the session list when the Ask Coach leaf is visible
  const {
    data: sessionsData,
    loading: sessionsLoading,
    error: sessionsLoadError,
  } = useApiResource<CoachSessionsResponse>("/api/coach/sessions", [active], {
    enabled: active,
  });

  // Prefer the list returned by the latest send/create until a newer GET arrives
  const sessions = useMemo(() => {
    if (sessionsOverride && sessionsOverride.loadedFrom === sessionsData) {
      return sessionsOverride.sessions;
    }
    return sessionsData?.sessions ?? [];
  }, [sessionsOverride, sessionsData]);

  // Prefer the stored session when it still exists; otherwise open the newest
  const selectedSessionId = useMemo(() => {
    if (sessions.length === 0) return null;
    if (
      storedSessionId &&
      sessions.some((session) => session.id === storedSessionId)
    ) {
      return storedSessionId;
    }
    return sessions[0]?.id ?? null;
  }, [sessions, storedSessionId]);

  const chatUrl =
    selectedSessionId != null
      ? `/api/coach/message?sessionId=${selectedSessionId}`
      : null;

  // Load the stored thread for the selected session
  const {
    data: chatData,
    loading: chatLoading,
    error: chatLoadError,
  } = useApiResource<CoachChatResponse>(chatUrl, [active, selectedSessionId], {
    enabled: active && selectedSessionId != null,
  });

  // Ignore a previous session's GET while the newly selected thread loads
  const chatMatchesSession =
    selectedSessionId != null && chatData?.sessionId === selectedSessionId;

  // Prefer the thread returned by the latest send until a newer GET arrives
  const messages = useMemo(() => {
    if (
      threadOverride &&
      threadOverride.sessionId === selectedSessionId &&
      threadOverride.loadedFrom === chatData
    ) {
      return threadOverride.messages;
    }
    return chatMatchesSession ? (chatData?.messages ?? []) : [];
  }, [threadOverride, chatData, selectedSessionId, chatMatchesSession]);

  const threadLoading =
    (sessionsLoading && sessions.length === 0) ||
    (selectedSessionId != null && !chatMatchesSession && !chatLoadError);

  /** Fold or unfold the session list and remember the choice */
  function toggleSessions() {
    writeStoredSessionsOpen(!sessionsOpen);
  }

  /** Switch the chat window to another stored session */
  function selectSession(sessionId: number) {
    if (sending || creatingSession || sessionId === selectedSessionId) return;
    writeStoredSessionId(sessionId);
    setThreadOverride(null);
    setPendingUserMessage(null);
    setError(null);
  }

  /** Initialize a blank session, reusing an unused one when the API returns it */
  async function startNewSession() {
    if (sending || creatingSession) return;
    const current = sessions.find((session) => session.id === selectedSessionId);
    // Already on a blank session: keep composing instead of stacking empties
    if (current && current.messageCount === 0) {
      setError(null);
      return;
    }
    setCreatingSession(true);
    setError(null);
    try {
      const data = await fetchJson<CoachSessionCreateResponse>(
        "/api/coach/sessions",
        { method: "POST" },
      );
      if (data.sessions) {
        setSessionsOverride({
          loadedFrom: sessionsData,
          sessions: data.sessions,
        });
      }
      if (data.session) {
        writeStoredSessionId(data.session.id);
        setThreadOverride(null);
        setMessage("");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start a coach session",
      );
    } finally {
      setCreatingSession(false);
    }
  }

  /** Submit the athlete message and refresh the memory list + thread */
  async function sendMessage() {
    const trimmed = message.trim();
    if (!trimmed || sending || selectedSessionId == null) return;
    writeStoredSessionId(selectedSessionId);
    setSending(true);
    setPendingUserMessage(trimmed);
    setError(null);
    setMessage("");
    try {
      const data = await fetchJson<CoachSendResponse>("/api/coach/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          sessionId: selectedSessionId,
        }),
      });
      setThreadOverride({
        loadedFrom: chatData,
        sessionId: selectedSessionId,
        messages: data.messages ?? [],
      });
      if (data.sessions) {
        setSessionsOverride({
          loadedFrom: sessionsData,
          sessions: data.sessions,
        });
      }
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

  return {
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
    loadError: sessionsLoadError ?? chatLoadError,
    toggleSessions,
    selectSession,
    startNewSession,
    sendMessage,
  };
}
