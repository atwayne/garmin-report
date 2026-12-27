/**
 * Runs once when the Next.js server starts.
 * Logs configured paths and ensures training_plan.db exists with migrations applied.
 */
export async function register() {
  // better-sqlite3 and path resolution are Node-only
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const {
    resolveDbPath,
    resolveFitsDir,
    resolveFitThumbnailsDir,
  } = await import("./lib/db");
  const { getPlanDb, resolvePlanDbPath } = await import("./lib/planDb");
  const { resolveLlmLogsDir } = await import("./lib/coachStorage");

  console.log(`Using SQLite database at ${resolveDbPath()}`);
  console.log(`Using training plan database at ${resolvePlanDbPath()}`);
  console.log(`Using LLM audit log directory at ${resolveLlmLogsDir()}`);
  console.log(`Using FIT files directory at ${resolveFitsDir()}`);
  console.log(
    `Using FIT thumbnails directory at ${resolveFitThumbnailsDir()}`,
  );

  // Create training_plan.db on a fresh volume and apply idempotent migrations
  getPlanDb();
  console.log(`Initialized training plan database at ${resolvePlanDbPath()}`);
}
