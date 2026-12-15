"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { DeleteIcon } from "@/components/ui/icons";
import type { CoachMemoryView } from "./coachTypes";

type TrainingMemoriesPanelProps = {
  /** Memories loaded by the CoachModule shell */
  memories: CoachMemoryView[];
  /** Shell-owned setter so deletes update the shared list */
  setMemories: Dispatch<SetStateAction<CoachMemoryView[]>>;
  /** Whether the shell is still loading coach data */
  loading: boolean;
  /** Shared error message (load + action failures) */
  error: string | null;
  /** Shell-owned error setter */
  setError: (error: string | null) => void;
};

/** Format stored creation / expiration values for the memory list */
export function formatMemoryDate(value: string): string {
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
 * Training Memories leaf: list of durable coach memories.
 * Memories can be reviewed and deleted, but not created or edited by hand.
 */
export function TrainingMemoriesPanel({
  memories,
  setMemories,
  loading,
  error,
  setError,
}: TrainingMemoriesPanelProps) {
  const [busy, setBusy] = useState<"idle" | "deleting">("idle");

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
    <>
      <div className="coach-module__header">
        <div>
          <h2 className="coach-module__title">Training Memories</h2>
          <p className="coach-module__copy muted">
            Durable facts the coach keeps for later analysis and plan updates.
            Review or delete them here; they are not hand-created.
          </p>
        </div>
      </div>

      <AsyncStatus error={error} errorClassName="coach-module__error" />

      <div className="coach-memories">
        {loading ? (
          <AsyncStatus loading loadingText="Loading memories…" />
        ) : memories.length === 0 ? (
          <AsyncStatus
            empty
            emptyText="No memories yet. The coach creates them from durable facts, preferences, injuries, and patterns that should influence later requests."
            className="coach-memories__empty"
          />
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
                  <DeleteIcon />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
