import { NextRequest, NextResponse } from "next/server";
import {
  loadCoachPeriodReviewContext,
  parseCoachReviewPreset,
  resolveCoachReviewPeriod,
} from "@/lib/coachReviewContext";
import type {
  CoachReviewPeriodKind,
  CoachReviewPreset,
} from "@/lib/coachReviewTypes";
import { listCoachMemories, isCoachMemoryExpired } from "@/lib/coachMemoryDb";
import {
  listCoachReviews,
  readCoachReview,
  writeCoachReview,
} from "@/lib/coachStorage";
import {
  isLlmProviderConfigError,
  reviewPeriodWithLlm,
} from "@/lib/llm";

/** Honest empty-state copy when the period has no recorded runs */
function emptyPeriodReviewMessage(label: string, from: string, to: string): string {
  return [
    `No recorded runs for **${label}** (${from} → ${to}).`,
    "",
    "There is not enough training data for a coaching review of this period.",
    "Log some runs, then ask again — the coach will not invent workouts that did not happen.",
  ].join("\n");
}

/**
 * GET /api/coach/review
 * - Without query: list saved period reviews
 * - With kind+from: return one saved review when present
 */
export async function GET(request: NextRequest) {
  try {
    const kindParam = request.nextUrl.searchParams.get("kind")?.trim() ?? "";
    const fromParam = request.nextUrl.searchParams.get("from")?.trim() ?? "";

    if (kindParam || fromParam) {
      if (kindParam !== "week" && kindParam !== "month") {
        return NextResponse.json(
          { error: "kind must be week or month" },
          { status: 400 },
        );
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromParam)) {
        return NextResponse.json(
          { error: "from must be YYYY-MM-DD" },
          { status: 400 },
        );
      }

      const saved = await readCoachReview(kindParam, fromParam);
      if (!saved) {
        return NextResponse.json({ exists: false });
      }

      return NextResponse.json({
        exists: true,
        review: saved.review,
        model: saved.model,
        savedAt: saved.savedAt,
        kind: saved.kind,
        from: saved.from,
        to: saved.to,
        label: saved.label,
      });
    }

    const reviews = await listCoachReviews();
    return NextResponse.json({
      reviews: reviews.map((entry) => ({
        review: entry.review,
        model: entry.model,
        savedAt: entry.savedAt,
        kind: entry.kind,
        from: entry.from,
        to: entry.to,
        label: entry.label,
      })),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load coach reviews";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/coach/review
 * Generate an on-demand weekly / monthly coaching review (explicit click only).
 * Body: { preset: "week-current" | "week-previous" | "month-current" | "month-previous" }
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      preset?: unknown;
    };
    const presetRaw =
      typeof body.preset === "string" ? body.preset.trim() : "";
    const parsed = parseCoachReviewPreset(presetRaw);
    if (!parsed) {
      return NextResponse.json(
        {
          error:
            "preset must be week-current, week-previous, month-current, or month-previous",
        },
        { status: 400 },
      );
    }

    const period = resolveCoachReviewPeriod(presetRaw as CoachReviewPreset);
    const context = loadCoachPeriodReviewContext(period);

    // Skip the LLM when there is nothing to review — never invent training
    if (context.empty) {
      const memories = listCoachMemories().map((memory) => ({
        ...memory,
        expired: isCoachMemoryExpired(memory.expiresAt),
      }));
      return NextResponse.json({
        empty: true,
        review: emptyPeriodReviewMessage(period.label, period.from, period.to),
        model: null,
        period,
        memories,
      });
    }

    const result = await reviewPeriodWithLlm(context);
    const memories = listCoachMemories().map((memory) => ({
      ...memory,
      expired: isCoachMemoryExpired(memory.expiresAt),
    }));

    return NextResponse.json({
      empty: false,
      review: result.review,
      model: result.model,
      period,
      memories,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate coach review";
    const status = isLlmProviderConfigError(error) ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

/**
 * PUT /api/coach/review
 * Save an unsaved period-review response for later revisit.
 */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      review?: unknown;
      model?: unknown;
      kind?: unknown;
      from?: unknown;
      to?: unknown;
      label?: unknown;
    };

    const review = typeof body.review === "string" ? body.review.trim() : "";
    const model = typeof body.model === "string" ? body.model.trim() : null;
    const kind =
      body.kind === "week" || body.kind === "month"
        ? (body.kind as CoachReviewPeriodKind)
        : null;
    const from = typeof body.from === "string" ? body.from.trim() : "";
    const to = typeof body.to === "string" ? body.to.trim() : "";
    const label = typeof body.label === "string" ? body.label.trim() : "";

    if (!review) {
      return NextResponse.json(
        { error: "Missing review markdown to save" },
        { status: 400 },
      );
    }
    if (!kind) {
      return NextResponse.json(
        { error: "kind must be week or month" },
        { status: 400 },
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return NextResponse.json(
        { error: "from and to must be YYYY-MM-DD" },
        { status: 400 },
      );
    }

    const saved = await writeCoachReview({
      review,
      model,
      kind,
      from,
      to,
      label: label || `${kind} ${from}`,
    });

    return NextResponse.json({
      exists: true,
      review: saved.review,
      model: saved.model,
      savedAt: saved.savedAt,
      kind: saved.kind,
      from: saved.from,
      to: saved.to,
      label: saved.label,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save coach review";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
