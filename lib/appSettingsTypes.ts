/** Athlete-editable app settings (client-safe types + defaults) */
export type AppSettings = {
  /** Ask the LLM provider to reason (think) before answering */
  llmReasoningEnabled: boolean;
};

/** Defaults match the previous hard-coded behaviour: reasoning off for speed */
export const DEFAULT_APP_SETTINGS: AppSettings = {
  llmReasoningEnabled: false,
};

/** Keys persisted in the app_settings table (one row per setting) */
export const APP_SETTING_KEY = {
  llmReasoningEnabled: "llm_reasoning_enabled",
} as const;
