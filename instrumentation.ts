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
  console.log(`Using SQLite database at ${resolveDbPath()}`);
}
