/** One entry point for reading a chat: the built-in rules, or the model when AI is on. */

import { aiEnabled, RULES_LABEL } from "@/lib/ai/mode"
import { extractWithConfig, type ExtractionResult } from "@/lib/ai/extraction"
import { buildHandoff } from "@/lib/ai/handoff"
import { PROVIDER_PRESETS, type LlmConfig } from "@/lib/ai/llm"
import { getLlmConfigForUser, getServerDefaultConfig } from "@/lib/ai/user-llm"
import type { Handoff } from "@/lib/export/handoff"
import { stripImageLinks } from "@/lib/import/image-markdown"
import { localExtraction, localHandoff } from "@/lib/local/analyze"

export async function extractChat(userId: string, content: string): Promise<ExtractionResult> {
  if (!aiEnabled()) return localExtraction(content)
  return extractWithConfig(await getLlmConfigForUser(userId), stripImageLinks(content))
}

/** `userId` is null for visitors without an account, who use the server's model. */
export async function handoffChat(userId: string | null, content: string): Promise<{ handoff: Handoff; writtenBy: string }> {
  if (!aiEnabled()) return { handoff: localHandoff(content), writtenBy: RULES_LABEL }
  const cfg: LlmConfig = userId ? await getLlmConfigForUser(userId) : getServerDefaultConfig()
  return { handoff: await buildHandoff(cfg, content), writtenBy: `${PROVIDER_PRESETS[cfg.provider].label} · ${cfg.model}` }
}
