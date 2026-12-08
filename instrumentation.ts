/**
 * Runs once when the Next.js server starts.
 * Logs the configured SQLite path so startup makes the data source obvious.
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
  const { resolvePlanDbPath } = await import("./lib/planDb");
  console.log(`Using SQLite database at ${resolveDbPath()}`);
  console.log(`Using training plan database at ${resolvePlanDbPath()}`);
  console.log(`Using FIT files directory at ${resolveFitsDir()}`);
  console.log(
    `Using FIT thumbnails directory at ${resolveFitThumbnailsDir()}`,
  );
}
