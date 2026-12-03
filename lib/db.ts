import Database from "better-sqlite3";
import path from "path";

// Reuse a single connection across hot reloads in development
const globalForDb = globalThis as unknown as {
  garminDb?: Database.Database;
};

/**
 * Returns a readonly SQLite connection to data/garmin.db.
 * Uses a process-wide singleton so the native binding is opened once.
 */
export function getDb(): Database.Database {
  if (globalForDb.garminDb) {
    return globalForDb.garminDb;
  }

  const dbPath = path.join(process.cwd(), "data", "garmin.db");
  const db = new Database(dbPath, { readonly: true, fileMustExist: true });

  // Favor longer-lived read connections during Next.js hot reload
  globalForDb.garminDb = db;
  return db;
}
