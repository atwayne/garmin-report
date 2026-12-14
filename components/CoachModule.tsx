"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ReactMarkdown from "react-markdown";
import type { CoachMemory } from "@/lib/coachMemoryTypes";
import type { HomeModuleId } from "@/lib/homeModule";

type CoachModuleProps = {
  /** Active home module — used to gate URL sync and memory reloads */
  homeModule: HomeModuleId;
};

/** Memory row returned by the Coach APIs */
type CoachMemoryView = CoachMemory & { expired?: boolean };

/** Shared 16×16 stroke icon props for Coach action buttons */
const ICON_PROPS = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  "aria-hidden": true as const,
};

/** Compose glyph used to expand the collapsed Tell Coach input */
function TellCoachIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M4 20h4l10.5-10.5a2.12 2.12 0 0 0-3-3L5 17v3Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.5 6.5 17.5 10.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Trash glyph for deleting a persisted memory */
function DeleteMemoryIcon() {
  return (
    <svg {...ICON_PROPS}>
      <path
        d="M3 6h18M9 6V4h6v2M8 6l1 14h6l1-14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Format stored creation / expiration values for the memory list */
function formatMemoryDate(value: string): string {
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Desktop Coach module: Tell Coach composer plus LLM-generated memory list.
 * Memories can be reviewed and deleted, but not created or edited by hand.
 */
export function CoachModule({ homeModule }: CoachModuleProps) {
  const router = useRouter();
  const active = homeModule === "coach";

  const [memories, setMemories] = useState<CoachMemoryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState<"idle" | "sending" | "deleting">("idle");
  const [reply, setReply] = useState<string | null>(null);
  const [replyModel, setReplyModel] = useState<string | null>(null);

  // Keep module=coach in the address bar while Coach is the active tab
  useEffect(() => {
    if (!active) return;
    router.replace("/?module=coach", { scroll: false });
  }, [active, router]);

  // Reload whenever the Coach tab becomes active so later LLM flows show up
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function loadMemories() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/coach/memories");
        const data = (await response.json()) as {
          memories?: CoachMemoryView[];
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "Failed to load coach memories");
        }
        if (cancelled) return;
        setMemories(data.memories ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load coach memories",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadMemories();
    return () => {
      cancelled = true;
    };
  }, [active]);

  /** Submit the Tell Coach message and refresh the memory list */
  async function handleSend() {
    const trimmed = message.trim();
    if (!trimmed) return;
    setBusy("sending");
    setError(null);
    try {
      const response = await fetch("/api/coach/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = (await response.json()) as {
        reply?: string;
        model?: string;
        memories?: CoachMemoryView[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to send coach message");
      }
      setReply(data.reply?.trim() || null);
      setReplyModel(data.model ?? null);
      setMemories(data.memories ?? []);
      setMessage("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to send coach message",
      );
    } finally {
      setBusy("idle");
    }
  }

  /** Soft-delete a memory as the athlete */
  async function handleDelete(memory: CoachMemoryView) {
    setBusy("deleting");
    setError(null);
    try {
      const response = await fetch(`/api/coach/memories/${memory.id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "Failed to delete memory");
      }
      setMemories((prev) => prev.filter((entry) => entry.id !== memory.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete memory");
    } finally {
      setBusy("idle");
    }
  }

  return (
    <section
      className="panel coach-module"
      aria-labelledby="home-module-tab-coach"
    >
      <div className="coach-module__header">
        <div>
          <h2 className="coach-module__title">Coach</h2>
          <p className="coach-module__copy muted">
            Tell the coach something new, then review the training memories it
            keeps for later analysis and plan updates.
          </p>
        </div>
        <button
          type="button"
          className="coach-module__compose-btn"
          aria-expanded={composerOpen}
          aria-controls="coach-tell-form"
          aria-label={composerOpen ? "Collapse Tell Coach" : "Expand Tell Coach"}
          title={composerOpen ? "Collapse Tell Coach" : "Tell Coach"}
          onClick={() => setComposerOpen((prev) => !prev)}
        >
          <TellCoachIcon />
        </button>
      </div>

      {/* Collapsed by default; expands into the plan-style notes field */}
      {composerOpen ? (
        <form
          id="coach-tell-form"
          className="coach-tell"
          onSubmit={(event) => {
            event.preventDefault();
            void handleSend();
          }}
        >
          <label className="plan-chat__label" htmlFor="coach-tell-input">
            Tell Coach
          </label>
          <textarea
            id="coach-tell-input"
            // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
            suppressHydrationWarning
            className="plan-chat__input"
            rows={3}
            placeholder="e.g. My left Achilles has been tight after long runs…"
            value={message}
            disabled={busy === "sending"}
            onChange={(event) => setMessage(event.target.value)}
          />
          <div className="coach-tell__actions">
            <button
              type="submit"
              className="btn btn--active"
              disabled={busy !== "idle" || message.trim().length === 0}
            >
              {busy === "sending" ? "Sending…" : "Send"}
            </button>
          </div>
        </form>
      ) : null}

      {error ? <p className="error coach-module__error">{error}</p> : null}

      {reply ? (
        <div className="coach-tell__reply">
          <p className="coach-response__meta muted">
            Coach reply{replyModel ? ` · via ${replyModel}` : ""}
          </p>
          <div className="coach-response__body">
            <ReactMarkdown>{reply}</ReactMarkdown>
          </div>
        </div>
      ) : null}

      <div className="coach-memories">
        <h3 className="coach-memories__title">Training memories</h3>
        {loading ? (
          <p className="muted">Loading memories…</p>
        ) : memories.length === 0 ? (
          <p className="muted coach-memories__empty">
            No memories yet. The coach creates them from durable facts,
            preferences, injuries, and patterns that should influence later
            requests.
          </p>
        ) : (
          <ul className="coach-memories__list">
            {memories.map((memory) => (
              <li key={memory.id} className="coach-memories__item">
                <div className="coach-memories__body">
                  <p className="coach-memories__info">{memory.information}</p>
                  <p className="coach-memories__meta muted">
                    Created {formatMemoryDate(memory.createdAt)}
                    {" · "}
                    Expires {formatMemoryDate(memory.expiresAt)}
                    {memory.expired ? " · Expired" : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="events-module__icon-btn"
                  disabled={busy !== "idle"}
                  title="Delete memory"
                  aria-label={`Delete memory: ${memory.information}`}
                  onClick={() => void handleDelete(memory)}
                >
                  <DeleteMemoryIcon />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
