import { promises as fs } from "fs";
import path from "path";
import { resolveDbPath } from "@/lib/db";

/** Filename stem for a saved coach write-up */
function coachFileName(activityId: number): string {
  return `${activityId}.md`;
}

/**
 * garmin-data root (sibling of garmin.db), where fits/ and fit_thumbnails/ live.
 */
export function resolveGarminDataRoot(): string {
  return path.dirname(resolveDbPath());
}

/** Absolute path to the coach/ folder next to fits and fit_thumbnails */
export function resolveCoachDir(): string {
  return path.join(resolveGarminDataRoot(), "coach");
}

/** Absolute path for one activity's saved coach markdown */
export function resolveCoachAnalysisPath(activityId: number): string {
  return path.join(resolveCoachDir(), coachFileName(activityId));
}

/** Parsed coach markdown saved on disk */
export type SavedCoachAnalysis = {
  analysis: string;
  model: string | null;
  savedAt: string | null;
  path: string;
};

/**
 * Split optional YAML-ish frontmatter from the markdown body.
 * Supports a minimal `---` … `---` block with `model` / `savedAt` keys.
 */
function parseCoachMarkdown(raw: string): {
  analysis: string;
  model: string | null;
  savedAt: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("---")) {
    return { analysis: trimmed, model: null, savedAt: null };
  }

  const end = trimmed.indexOf("\n---", 3);
  if (end === -1) {
    return { analysis: trimmed, model: null, savedAt: null };
  }

  const frontmatter = trimmed.slice(3, end).trim();
  const body = trimmed.slice(end + 4).trim();

  let model: string | null = null;
  let savedAt: string | null = null;
  for (const line of frontmatter.split("\n")) {
    const match = line.match(/^(model|savedAt)\s*:\s*(.+)\s*$/);
    if (!match) continue;
    const value = match[2].trim();
    if (match[1] === "model") model = value || null;
    if (match[1] === "savedAt") savedAt = value || null;
  }

  return { analysis: body, model, savedAt };
}

/** Serialize analysis + metadata into the on-disk markdown format */
export function formatCoachMarkdown(
  analysis: string,
  model: string | null,
): string {
  const savedAt = new Date().toISOString();
  const safeModel = (model ?? "deepseek").replace(/\s+/g, " ").trim();
  return [
    "---",
    `model: ${safeModel}`,
    `savedAt: ${savedAt}`,
    "---",
    "",
    analysis.trim(),
    "",
  ].join("\n");
}

/** Read a saved coach analysis when present; otherwise null */
export async function readCoachAnalysis(
  activityId: number,
): Promise<SavedCoachAnalysis | null> {
  const filePath = resolveCoachAnalysisPath(activityId);

  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = parseCoachMarkdown(raw);
    if (!parsed.analysis) return null;
    return { ...parsed, path: filePath };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : null;
    if (code === "ENOENT") return null;
    throw error;
  }
}

/** Persist coach analysis under garmin-data/coach/{activityId}.md */
export async function writeCoachAnalysis(
  activityId: number,
  analysis: string,
  model: string | null,
): Promise<SavedCoachAnalysis> {
  const coachDir = resolveCoachDir();
  const filePath = resolveCoachAnalysisPath(activityId);
  const markdown = formatCoachMarkdown(analysis, model);

  await fs.mkdir(coachDir, { recursive: true });
  await fs.writeFile(filePath, markdown, "utf8");

  const parsed = parseCoachMarkdown(markdown);
  return { ...parsed, path: filePath };
}
