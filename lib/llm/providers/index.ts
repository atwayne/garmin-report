import { deepseekProvider } from "@/lib/llm/providers/deepseek";
import type { LlmProvider } from "@/lib/llm/providers/types";
import {
  LLM_PROVIDER_IDS,
  type LlmProviderId,
} from "@/lib/llm/types";

/** Registry of known LLM providers keyed by id */
const PROVIDERS: Record<LlmProviderId, LlmProvider> = {
  deepseek: deepseekProvider,
};

/** Default provider when LLM_PROVIDER is unset */
const DEFAULT_PROVIDER_ID: LlmProviderId = "deepseek";

/** Read and validate LLM_PROVIDER from the environment */
function readConfiguredProviderId(): LlmProviderId {
  const raw = process.env.LLM_PROVIDER?.trim().toLowerCase();
  if (!raw) return DEFAULT_PROVIDER_ID;
  if ((LLM_PROVIDER_IDS as readonly string[]).includes(raw)) {
    return raw as LlmProviderId;
  }
  throw new Error(
    `Unknown LLM_PROVIDER "${raw}". Supported: ${LLM_PROVIDER_IDS.join(", ")}`,
  );
}

/** Resolve the active LLM provider from env (defaults to DeepSeek) */
export function getActiveLlmProvider(): LlmProvider {
  return PROVIDERS[readConfiguredProviderId()];
}

export type { LlmProvider } from "@/lib/llm/providers/types";
export { deepseekProvider } from "@/lib/llm/providers/deepseek";
