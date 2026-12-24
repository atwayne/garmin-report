import {
  APP_SETTING_KEY,
  DEFAULT_APP_SETTINGS,
  type AppSettings,
} from "@/lib/appSettingsTypes";
import { getPlanDb } from "@/lib/planDb";

/** Create the key/value settings table on first use (idempotent) */
function ensureSettingsTable(): ReturnType<typeof getPlanDb> {
  const db = getPlanDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return db;
}

/** Read one stored setting value, or null when it was never saved */
function readSetting(key: string): string | null {
  const row = ensureSettingsTable()
    .prepare("SELECT value FROM app_settings WHERE key = ?")
    .get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

/** Upsert one setting value */
function writeSetting(key: string, value: string): void {
  ensureSettingsTable()
    .prepare(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (@key, @value, @updatedAt)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at`,
    )
    .run({ key, value, updatedAt: new Date().toISOString() });
}

/** Load all settings, falling back to defaults for unsaved keys */
export function getAppSettings(): AppSettings {
  const reasoning = readSetting(APP_SETTING_KEY.llmReasoningEnabled);
  return {
    llmReasoningEnabled:
      reasoning == null
        ? DEFAULT_APP_SETTINGS.llmReasoningEnabled
        : reasoning === "true",
  };
}

/** Persist a partial settings update and return the merged result */
export function saveAppSettings(patch: Partial<AppSettings>): AppSettings {
  if (typeof patch.llmReasoningEnabled === "boolean") {
    writeSetting(
      APP_SETTING_KEY.llmReasoningEnabled,
      patch.llmReasoningEnabled ? "true" : "false",
    );
  }
  return getAppSettings();
}
