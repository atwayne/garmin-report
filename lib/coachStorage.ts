import { promises as fs } from "fs";
import path from "path";
import type {
  CoachReviewPeriodKind,
  SavedCoachReview,
} from "@/lib/coachReviewTypes";
import { resolveDbPath } from "@/lib/db";

/** Filename stem for a saved coach write-up */
function coachFileName(activityId: number): string {
  return `${activityId}.md`;
}

/** Filename for a saved period review: review-week-2026-03-10.md */
function coachReviewFileName(kind: CoachReviewPeriodKind, from: string): string {
  return `review-${kind}-${from}.md`;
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

/** Absolute path to llm-logs/ beside training_plan.db, coach/, fits/, and fit_thumbnails/ */
export function resolveLlmLogsDir(): string {
  return path.join(resolveGarminDataRoot(), "llm-logs");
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
  const safeModel = (model ?? "llm").replace(/\s+/g, " ").trim();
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

/** Absolute path for one period review markdown */
export function resolveCoachReviewPath(
  kind: CoachReviewPeriodKind,
  from: string,
): string {
  return path.join(resolveCoachDir(), coachReviewFileName(kind, from));
}

/**
 * Parse period-review frontmatter (model / savedAt / kind / from / to / label)
 * plus the markdown body.
 */
function parseCoachReviewMarkdown(raw: string): {
  review: string;
  model: string | null;
  savedAt: string | null;
  kind: CoachReviewPeriodKind | null;
  from: string | null;
  to: string | null;
  label: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("---")) {
    return {
      review: trimmed,
      model: null,
      savedAt: null,
      kind: null,
      from: null,
      to: null,
      label: null,
    };
  }

  const end = trimmed.indexOf("\n---", 3);
  if (end === -1) {
    return {
      review: trimmed,
      model: null,
      savedAt: null,
      kind: null,
      from: null,
      to: null,
      label: null,
    };
  }

  const frontmatter = trimmed.slice(3, end).trim();
  const body = trimmed.slice(end + 4).trim();

  let model: string | null = null;
  let savedAt: string | null = null;
  let kind: CoachReviewPeriodKind | null = null;
  let from: string | null = null;
  let to: string | null = null;
  let label: string | null = null;

  for (const line of frontmatter.split("\n")) {
    const match = line.match(/^(model|savedAt|kind|from|to|label)\s*:\s*(.+)\s*$/);
    if (!match) continue;
    const value = match[2].trim();
    if (match[1] === "model") model = value || null;
    if (match[1] === "savedAt") savedAt = value || null;
    if (match[1] === "kind" && (value === "week" || value === "month")) {
      kind = value;
    }
    if (match[1] === "from") from = value || null;
    if (match[1] === "to") to = value || null;
    if (match[1] === "label") label = value || null;
  }

  return { review: body, model, savedAt, kind, from, to, label };
}

/** Serialize a period review + metadata into on-disk markdown */
export function formatCoachReviewMarkdown(input: {
  review: string;
  model: string | null;
  kind: CoachReviewPeriodKind;
  from: string;
  to: string;
  label: string;
}): string {
  const savedAt = new Date().toISOString();
  const safeModel = (input.model ?? "llm").replace(/\s+/g, " ").trim();
  const safeLabel = input.label.replace(/\s+/g, " ").trim();
  return [
    "---",
    `model: ${safeModel}`,
    `savedAt: ${savedAt}`,
    `kind: ${input.kind}`,
    `from: ${input.from}`,
    `to: ${input.to}`,
    `label: ${safeLabel}`,
    "---",
    "",
    input.review.trim(),
    "",
  ].join("\n");
}

/** Read a saved period review when present; otherwise null */
export async function readCoachReview(
  kind: CoachReviewPeriodKind,
  from: string,
): Promise<SavedCoachReview | null> {
  const filePath = resolveCoachReviewPath(kind, from);

  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = parseCoachReviewMarkdown(raw);
    if (!parsed.review) return null;
    return {
      review: parsed.review,
      model: parsed.model,
      savedAt: parsed.savedAt,
      kind: parsed.kind ?? kind,
      from: parsed.from ?? from,
      to: parsed.to ?? from,
      label: parsed.label ?? `${kind} ${from}`,
      path: filePath,
    };
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : null;
    if (code === "ENOENT") return null;
    throw error;
  }
}

/** Persist a period review under garmin-data/coach/review-{kind}-{from}.md */
export async function writeCoachReview(input: {
  review: string;
  model: string | null;
  kind: CoachReviewPeriodKind;
  from: string;
  to: string;
  label: string;
}): Promise<SavedCoachReview> {
  const coachDir = resolveCoachDir();
  const filePath = resolveCoachReviewPath(input.kind, input.from);
  const markdown = formatCoachReviewMarkdown(input);

  await fs.mkdir(coachDir, { recursive: true });
  await fs.writeFile(filePath, markdown, "utf8");

  const parsed = parseCoachReviewMarkdown(markdown);
  return {
    review: parsed.review,
    model: parsed.model,
    savedAt: parsed.savedAt,
    kind: parsed.kind ?? input.kind,
    from: parsed.from ?? input.from,
    to: parsed.to ?? input.to,
    label: parsed.label ?? input.label,
    path: filePath,
  };
}

/**
 * List saved period reviews (newest first by savedAt / filename).
 * Skips non-review markdown such as per-activity analyse files.
 */
export async function listCoachReviews(): Promise<SavedCoachReview[]> {
  const coachDir = resolveCoachDir();

  let entries: string[];
  try {
    entries = await fs.readdir(coachDir);
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? String((error as { code?: unknown }).code)
        : null;
    if (code === "ENOENT") return [];
    throw error;
  }

  const reviews: SavedCoachReview[] = [];
  for (const entry of entries) {
    const match = /^review-(week|month)-(\d{4}-\d{2}-\d{2})\.md$/.exec(entry);
    if (!match) continue;
    const kind = match[1] as CoachReviewPeriodKind;
    const from = match[2];
    const saved = await readCoachReview(kind, from);
    if (saved) reviews.push(saved);
  }

  reviews.sort((a, b) => {
    const aKey = a.savedAt ?? a.from;
    const bKey = b.savedAt ?? b.from;
    return aKey < bKey ? 1 : aKey > bKey ? -1 : 0;
  });

  return reviews;
}
