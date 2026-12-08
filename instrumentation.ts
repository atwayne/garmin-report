/**
 * Runs once when the Next.js server starts.
 * Logs the configured SQLite path so startup makes the data source obvious.
 */
export async function register() {
  // better-sqlite3 and path resolution are Node-only
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const { resolveDbPath } = await import("./lib/db");
  const { resolvePlanDbPath } = await import("./lib/planDb");
  console.log(`Using SQLite database at ${resolveDbPath()}`);
  console.log(`Using training plan database at ${resolvePlanDbPath()}`);
}
