import Database from "better-sqlite3";
import os from "os";
import path from "path";

/** Env var shared with garmin-data for the SQLite file location */
const DB_PATH_ENV = "GARMIN_DB_PATH";

/** Default relative path used when GARMIN_DB_PATH is unset */
const DEFAULT_DB_PATH = path.join("data", "garmin.db");

// Reuse a single connection across hot reloads in development
const globalForDb = globalThis as unknown as {
  garminDb?: Database.Database;
};

/**
 * Resolve the configured SQLite path.
 * Supports ~ (home), absolute paths, and paths relative to the repo root.
 */
export function resolveDbPath(): string {
  const configured = process.env[DB_PATH_ENV]?.trim() || DEFAULT_DB_PATH;

  // Expand ~/... to the current user's home directory
  const withHome =
    configured === "~" || configured.startsWith("~/")
      ? path.join(os.homedir(), configured.slice(2))
      : configured;

  // Relative paths resolve from the project working directory
  return path.isAbsolute(withHome)
    ? path.normalize(withHome)
    : path.resolve(process.cwd(), withHome);
}

/**
 * Returns a readonly SQLite connection to the configured garmin database.
 * Uses a process-wide singleton so the native binding is opened once.
 */
export function getDb(): Database.Database {
  if (globalForDb.garminDb) {
    return globalForDb.garminDb;
  }

  const dbPath = resolveDbPath();
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });

  // Favor longer-lived read connections during Next.js hot reload
  globalForDb.garminDb = db;
  return db;
}
