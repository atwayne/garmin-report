import { redirect } from "next/navigation";

/**
 * Legacy bookmark for the header LLM history button.
 * History now lives under Coach → LLM History on the home page.
 */
export default function LlmHistoryPage() {
  redirect("/?module=llm-history");
}
