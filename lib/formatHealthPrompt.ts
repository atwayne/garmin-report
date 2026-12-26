import { formatSleepHours } from "@/lib/format";
import type { HealthMetrics } from "@/lib/health";

/** Inclusive YYYY-MM-DD window used in health prompt headings */
export type HealthPromptRange = {
  from: string;
  to: string;
};

/** Compact overnight sleep lines for coach tools and prompts */
function formatSleepLines(
  rows: HealthMetrics["sleep"],
  heading: string,
): string {
  if (rows.length === 0) {
    return `${heading} none in range.`;
  }
  const lines = rows.map((row) => {
    const score =
      row.sleepScore != null ? `score=${Math.round(row.sleepScore)}` : "score=—";
    return [
      `- ${row.calendarDate}:`,
      score,
      `total=${formatSleepHours(row.totalSleepS)}`,
      `deep=${formatSleepHours(row.deepSleepS)}`,
      `rem=${formatSleepHours(row.remSleepS)}`,
    ].join(" ");
  });
  return [heading, ...lines].join("\n");
}

/** Compact HRV status lines for coach tools and prompts */
function formatHrvLines(rows: HealthMetrics["hrv"], heading: string): string {
  if (rows.length === 0) {
    return `${heading} none in range.`;
  }
  const lines = rows.map((row) => {
    const night =
      row.lastNightAvg != null ? `${Math.round(row.lastNightAvg)} ms` : "—";
    const weekly =
      row.weeklyAvg != null ? `${Math.round(row.weeklyAvg)} ms` : "—";
    const status = row.status?.trim() || "—";
    return `- ${row.calendarDate}: lastNight=${night}, weeklyAvg=${weekly}, status=${status}`;
  });
  return [heading, ...lines].join("\n");
}

/** Compact body-battery lines for coach tools */
function formatBodyBatteryLines(
  rows: HealthMetrics["bodyBattery"],
  heading: string,
): string {
  if (rows.length === 0) {
    return `${heading} none in range.`;
  }
  const lines = rows.map((row) =>
    [
      `- ${row.calendarDate}:`,
      `charged=${row.charged ?? "—"}`,
      `drained=${row.drained ?? "—"}`,
      `high=${row.highest ?? "—"}`,
      `low=${row.lowest ?? "—"}`,
    ].join(" "),
  );
  return [heading, ...lines].join("\n");
}

/** Compact resting-HR lines for coach tools */
function formatRestingHrLines(
  rows: HealthMetrics["restingHr"],
  heading: string,
): string {
  if (rows.length === 0) {
    return `${heading} none in range.`;
  }
  const lines = rows.map((row) => {
    const resting =
      row.restingHr != null ? `${Math.round(row.restingHr)} bpm` : "—";
    const weekly =
      row.lastSevenDaysAvgRestingHr != null
        ? `${Math.round(row.lastSevenDaysAvgRestingHr)} bpm`
        : "—";
    return `- ${row.calendarDate}: resting=${resting}, last7Avg=${weekly}`;
  });
  return [heading, ...lines].join("\n");
}

/** Compact running VO₂ max lines for coach tools */
function formatVo2MaxLines(
  rows: HealthMetrics["vo2Max"],
  heading: string,
): string {
  if (rows.length === 0) {
    return `${heading} none in range.`;
  }
  const lines = rows.map((row) => {
    const vo2 = row.vo2Max != null ? row.vo2Max.toFixed(1) : "—";
    const age = row.fitnessAge != null ? String(Math.round(row.fitnessAge)) : "—";
    return `- ${row.calendarDate}: vo2Max=${vo2}, fitnessAge=${age}`;
  });
  return [heading, ...lines].join("\n");
}

/**
 * Format sleep, HRV, body battery, resting HR, and VO₂ max for one date range.
 * Empty series stay explicit so the coach does not invent readings.
 */
export function formatHealthMetricsPrompt(
  metrics: HealthMetrics,
  range: HealthPromptRange,
): string {
  const window = `${range.from} → ${range.to}`;
  return [
    formatSleepLines(metrics.sleep, `Sleep (${window}):`),
    formatHrvLines(metrics.hrv, `HRV (${window}):`),
    formatBodyBatteryLines(metrics.bodyBattery, `Body battery (${window}):`),
    formatRestingHrLines(metrics.restingHr, `Resting HR (${window}):`),
    formatVo2MaxLines(metrics.vo2Max, `VO₂ max (${window}):`),
  ].join("\n\n");
}
