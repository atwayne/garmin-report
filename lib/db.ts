import Database from "better-sqlite3";
import os from "os";
import path from "path";

/** Env var shared with garmin-data for the SQLite file location */
const DB_PATH_ENV = "GARMIN_DB_PATH";

/** Env var for the folder that holds FIT files (DB stores filename only) */
const FITS_DIR_ENV = "GARMIN_FITS_DIR";

/** Env var for the folder that holds course-shape SVGs (DB stores filename only) */
const FIT_THUMBNAILS_DIR_ENV = "GARMIN_FIT_THUMBNAILS_DIR";

/** Default relative path used when GARMIN_DB_PATH is unset */
const DEFAULT_DB_PATH = path.join("data", "garmin.db");

/** Default FIT download folder when GARMIN_FITS_DIR is unset */
const DEFAULT_FITS_DIR = "~/OneDrive/marathon/garmin-data/fits";

/** Default course thumbnail folder when GARMIN_FIT_THUMBNAILS_DIR is unset */
const DEFAULT_FIT_THUMBNAILS_DIR =
  "~/OneDrive/marathon/garmin-data/fit_thumbnails";

// Reuse a single connection across hot reloads in development
const globalForDb = globalThis as unknown as {
  garminDb?: Database.Database;
};

/**
 * Expand ~ and resolve relative paths against the repo root.
 * Shared by SQLite + FIT asset directory configuration.
 */
export function resolveConfiguredPath(configured: string): string {
  const trimmed = configured.trim();

  // Expand ~/... to the current user's home directory
  const withHome =
    trimmed === "~" || trimmed.startsWith("~/")
      ? path.join(os.homedir(), trimmed.slice(2))
      : trimmed;

  // Relative paths resolve from the project working directory
  return path.isAbsolute(withHome)
    ? path.normalize(withHome)
    : path.resolve(process.cwd(), withHome);
}

/**
 * Resolve the configured SQLite path.
 * Supports ~ (home), absolute paths, and paths relative to the repo root.
 */
export function resolveDbPath(): string {
  const configured = process.env[DB_PATH_ENV]?.trim() || DEFAULT_DB_PATH;
  return resolveConfiguredPath(configured);
}

/** Absolute directory that holds FIT files referenced by activities.fit_path */
export function resolveFitsDir(): string {
  const configured = process.env[FITS_DIR_ENV]?.trim() || DEFAULT_FITS_DIR;
  return resolveConfiguredPath(configured);
}

/**
 * Absolute directory that holds course-shape SVGs referenced by
 * activities.fit_thumbnail_path.
 */
export function resolveFitThumbnailsDir(): string {
  const configured =
    process.env[FIT_THUMBNAILS_DIR_ENV]?.trim() || DEFAULT_FIT_THUMBNAILS_DIR;
  return resolveConfiguredPath(configured);
}

/**
 * Join a configured root directory with a DB-stored filename.
 * Uses basename so accidental absolute/legacy values still resolve under root.
 */
export function joinAssetPath(
  rootDir: string,
  storedName: string | null | undefined,
): string | null {
  const name = storedName?.trim();
  if (!name) return null;
  return path.join(rootDir, path.basename(name));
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
