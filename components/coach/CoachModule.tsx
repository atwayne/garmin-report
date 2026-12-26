"use client";

import { useEffect, useState } from "react";
import type { CoachModuleId } from "@/lib/homeModule";
import { AskCoachPanel } from "./AskCoachPanel";
import type { CoachMemoryView } from "./coachTypes";
import { TrainingMemoriesPanel } from "./TrainingMemoriesPanel";

type CoachModuleProps = {
  /** Ask Coach conversation vs Training Memories list */
  section: CoachModuleId;
  /** Whether any Coach leaf is selected (gates memory reloads) */
  active: boolean;
};

/**
 * Desktop Coach leaves: thin shell that loads shared memories
 * and renders the panel for `section`.
 */
export function CoachModule({ section, active }: CoachModuleProps) {
  // Page owns `module` in the URL; Coach has no private query keys
  const showAsk = section === "ask-coach";
  const showMemories = section === "training-memories";
  const [memories, setMemories] = useState<CoachMemoryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reload whenever the Coach tab becomes active so later LLM flows show up
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    async function loadCoachData() {
      setLoading(true);
      setError(null);
      try {
        const memoriesResponse = await fetch("/api/coach/memories");
        const memoriesData = (await memoriesResponse.json()) as {
          memories?: CoachMemoryView[];
          error?: string;
        };
        if (!memoriesResponse.ok) {
          throw new Error(memoriesData.error ?? "Failed to load coach memories");
        }
        if (cancelled) return;
        setMemories(memoriesData.memories ?? []);
      } catch (err) {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load coach data",
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCoachData();
    return () => {
      cancelled = true;
    };
  }, [active]);

  return (
    <section
      className={`panel coach-module${showAsk ? " coach-module--chat" : ""}`}
      aria-labelledby={`home-module-tab-${section}`}
    >
      {/* Keep Ask Coach mounted across leaf switches so draft/reply state survives */}
      <div hidden={!showAsk} className={showAsk ? "coach-chat__mount" : undefined}>
        <AskCoachPanel
          active={active && showAsk}
          setMemories={setMemories}
          error={error}
          setError={setError}
        />
      </div>

      {/* Memories panel can remount; list data lives in this shell */}
      {showMemories ? (
        <TrainingMemoriesPanel
          memories={memories}
          setMemories={setMemories}
          loading={loading}
          error={error}
          setError={setError}
        />
      ) : null}
    </section>
  );
}
