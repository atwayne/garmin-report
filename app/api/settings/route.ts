import { NextRequest, NextResponse } from "next/server";
import { getAppSettings, saveAppSettings } from "@/lib/appSettingsDb";
import type { AppSettings } from "@/lib/appSettingsTypes";

/** GET /api/settings — current app settings (defaults when unsaved) */
export async function GET() {
  try {
    return NextResponse.json(getAppSettings());
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/** PUT /api/settings — save a partial settings update */
export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<AppSettings>;

    // Reject payloads that carry no valid setting
    if (typeof body.llmReasoningEnabled !== "boolean") {
      return NextResponse.json(
        { error: "llmReasoningEnabled must be true or false" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      saveAppSettings({ llmReasoningEnabled: body.llmReasoningEnabled }),
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to save settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
