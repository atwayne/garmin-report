"use client";

import { useState } from "react";
import { AsyncStatus } from "@/components/ui/AsyncStatus";
import { fetchJson, useApiResource } from "@/lib/clientApi";
import type { AppSettings } from "@/lib/appSettingsTypes";

type SettingsModuleProps = {
  /** When false, skip fetch so inactive home panels stay quiet */
  active?: boolean;
};

/**
 * Settings leaf: app-wide preferences grouped into sections.
 * Currently one section — LLM — with a reasoning on/off toggle that is
 * saved immediately and read by every server-side LLM request.
 */
export function SettingsModule({ active = true }: SettingsModuleProps) {
  const { data, loading, error } = useApiResource<AppSettings>(
    "/api/settings",
    [active],
    { enabled: active },
  );

  // Locally saved value wins over the fetched one after the athlete edits
  const [saved, setSaved] = useState<AppSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const settings = saved ?? data;

  /** Persist the reasoning choice right away (no separate save button) */
  const updateReasoning = async (enabled: boolean) => {
    setSaving(true);
    setSaveError(null);
    try {
      const next = await fetchJson<AppSettings>("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ llmReasoningEnabled: enabled }),
      });
      setSaved(next);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="panel llm-history"
      aria-labelledby="home-module-tab-settings"
    >
      <div className="llm-history__header">
        <h2 className="llm-history__title">Settings</h2>
        <p className="llm-history__copy settings__intro muted">
          Preferences that apply across the whole app. Changes save
          automatically.
        </p>
      </div>

      {error ? (
        <AsyncStatus error={error} />
      ) : loading || !settings ? (
        <AsyncStatus loading loadingText="Loading settings…" />
      ) : (
        // LLM section
        <section
          className="settings__section"
          aria-labelledby="settings-section-llm"
        >
          <h3 className="settings__section-title" id="settings-section-llm">
            LLM
          </h3>

          <div className="settings__card">
            {/* Reasoning row: description + status left, switch right */}
            <div className="settings__row">
              <div className="settings__row-text">
                <span className="settings__row-title" id="setting-reasoning">
                  Enable reasoning
                </span>
                <p className="settings__row-desc muted">
                  Let the model think before it answers. Gives deeper results
                  but is slower. Applies to coach analysis, Tell Coach and plan
                  builds.
                </p>
                {/* Current saved state, announced politely to screen readers */}
                <p
                  className={
                    settings.llmReasoningEnabled
                      ? "settings__row-status settings__row-status--on"
                      : "settings__row-status"
                  }
                  role="status"
                >
                  Reasoning is{" "}
                  {settings.llmReasoningEnabled ? "enabled" : "disabled"} for
                  upcoming requests.
                </p>
              </div>

              {/* Shared on/off switch (same control as plan-vs-actual filters) */}
              <label className="toggle settings__row-control">
                <input
                  type="checkbox"
                  role="switch"
                  aria-labelledby="setting-reasoning"
                  // iOS Chrome/Edge injects __gCrUniqueID on form controls before hydration
                  suppressHydrationWarning
                  className="toggle__input"
                  checked={settings.llmReasoningEnabled}
                  aria-checked={settings.llmReasoningEnabled}
                  disabled={saving}
                  onChange={(event) =>
                    void updateReasoning(event.target.checked)
                  }
                />
                <span className="toggle__track" aria-hidden="true">
                  <span className="toggle__thumb" />
                </span>
              </label>
            </div>
          </div>

          {saveError ? <AsyncStatus error={saveError} /> : null}
        </section>
      )}
    </section>
  );
}
