import fs from "fs";
import path from "path";
import { gunzipSync, gzipSync } from "zlib";
import { resolveGarminDataRoot, resolveLlmLogsDir } from "@/lib/coachStorage";

/** On-disk JSON stored inside each gzipped LLM audit body */
export type LlmLogBodyFile = {
  /** Full request for a turn's first round; newly appended messages for later rounds */
  request: string;
  /** Model response text when the call succeeded */
  response: string | null;
  /** True when `request` is only the delta since the previous tool-loop round */
  incremental: boolean;
};

/** Relative body path: llm-logs/YYYY/MM/{id}.txt.gz */
const LLM_LOG_BODY_PATH =
  /^llm-logs\/(\d{4})\/(\d{2})\/(\d+)\.txt\.gz$/;

/** Marker that formatLlmRequestLog appends after the message blocks */
const TOOLS_SEPARATOR = "\n\n[tools]\n";

/** UTF-8 byte length used for llm_logs size columns */
export function utf8ByteLength(text: string | null | undefined): number {
  if (!text) return 0;
  return Buffer.byteLength(text, "utf8");
}

/**
 * Year/month folders from an ISO timestamp, falling back to "now" when the
 * stored created_at value is missing or malformed.
 */
export function llmLogDateParts(createdAt: string): { year: string; month: string } {
  const match = /^(\d{4})-(\d{2})/.exec(createdAt.trim());
  if (match) {
    return { year: match[1], month: match[2] };
  }
  const now = new Date();
  return {
    year: String(now.getUTCFullYear()),
    month: String(now.getUTCMonth() + 1).padStart(2, "0"),
  };
}

/** Relative path for one audit body, using the log id as the filename */
export function relativeLlmLogBodyPath(createdAt: string, id: number): string {
  const { year, month } = llmLogDateParts(createdAt);
  return path.posix.join("llm-logs", year, month, `${id}.txt.gz`);
}

/**
 * Resolve a stored relative body path to an absolute file.
 * Rejects anything that is not a canonical llm-logs/YYYY/MM/{id}.txt.gz path.
 */
export function resolveLlmLogBodyFile(relativePath: string): string {
  const normalized = relativePath.replace(/\\/g, "/").trim();
  if (!LLM_LOG_BODY_PATH.test(normalized)) {
    throw new Error("Invalid LLM log body path");
  }
  const absolute = path.resolve(resolveGarminDataRoot(), normalized);
  const root = path.resolve(resolveLlmLogsDir());
  // Keep reads inside llm-logs/ even if a stored path were later loosened
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) {
    throw new Error("LLM log body path escaped the log directory");
  }
  return absolute;
}

/** Create llm-logs/ (and year/month parents) when the first body is written */
export function ensureLlmLogBodyDir(relativePath: string): void {
  const absolute = resolveLlmLogBodyFile(relativePath);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
}

/** Gzip one audit body to disk, writing a temp file then renaming into place */
export function writeLlmLogBody(
  relativePath: string,
  body: LlmLogBodyFile,
): void {
  ensureLlmLogBodyDir(relativePath);
  const absolute = resolveLlmLogBodyFile(relativePath);
  const tempPath = `${absolute}.tmp`;
  const payload = gzipSync(Buffer.from(JSON.stringify(body), "utf8"));
  fs.writeFileSync(tempPath, payload);
  fs.renameSync(tempPath, absolute);
}

/** Read and parse one gzipped audit body; throws when the file is missing or invalid */
export function readLlmLogBody(relativePath: string): LlmLogBodyFile {
  const absolute = resolveLlmLogBodyFile(relativePath);
  const compressed = fs.readFileSync(absolute);
  const raw = gunzipSync(compressed).toString("utf8");
  const parsed = JSON.parse(raw) as Partial<LlmLogBodyFile>;
  return {
    request: typeof parsed.request === "string" ? parsed.request : "",
    response: typeof parsed.response === "string" ? parsed.response : null,
    incremental: Boolean(parsed.incremental),
  };
}

/** Split a formatted request into message text and the trailing [tools] block */
export function splitLlmRequestTools(request: string): {
  body: string;
  tools: string;
} {
  const index = request.lastIndexOf(TOOLS_SEPARATOR);
  if (index === -1) {
    return { body: request, tools: "" };
  }
  return {
    body: request.slice(0, index),
    tools: request.slice(index),
  };
}

/**
 * Rebuild the full formatted request from a tool-loop chain.
 * The first part is the complete opening request; later parts are deltas.
 */
export function assembleIncrementalLlmRequest(parts: string[]): string {
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];

  const bodies = parts.map((part) => splitLlmRequestTools(part).body);
  const lastTools =
    splitLlmRequestTools(parts[parts.length - 1]).tools ||
    splitLlmRequestTools(parts[0]).tools;
  return `${bodies.filter((body) => body.length > 0).join("\n\n")}${lastTools}`;
}
