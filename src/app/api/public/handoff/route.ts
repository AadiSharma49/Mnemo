import { NextResponse } from "next/server"
import { buildHandoff } from "@/lib/ai/handoff"
import { getServerDefaultConfig } from "@/lib/ai/user-llm"
import { LlmError } from "@/lib/ai/llm"
import { fetchSharedConversation, ShareImportError } from "@/lib/import/share-url"
import { isPublicTryEnabled, takeTrySlot, TRY_MAX_CHARS } from "@/lib/public-try"

export const maxDuration = 300

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Makes a handoff for a visitor without an account. Nothing is saved. */
export async function POST(request: Request) {
  if (!isPublicTryEnabled()) return fail("Not found", 404)

  let body: { url?: unknown; text?: unknown }
  try {
    body = await request.json()
  } catch {
    return fail("Invalid request", 400)
  }
  const url = typeof body.url === "string" ? body.url.trim() : ""
  const text = typeof body.text === "string" ? body.text.trim() : ""
  if (!url && text.length < 200) return fail("Paste a share link, or at least a few messages of the chat.", 400)

  const tooLong = "This chat is too long for the free try. Sign up to hand over long chats."
  if (text.length > TRY_MAX_CHARS) return fail(tooLong, 413)

  try {
    const cfg = getServerDefaultConfig()
    const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"
    const limited = takeTrySlot(visitor)
    if (limited) return fail(limited, 429)

    let title = "My chat"
    let content = text
    if (url) {
      const shared = await fetchSharedConversation(url)
      title = shared.title
      content = shared.content
      if (content.length > TRY_MAX_CHARS) return fail(tooLong, 413)
    }

    const handoff = await buildHandoff(cfg, content)
    return NextResponse.json({ title, handoff }, { headers: { "Cache-Control": "no-store" } })
  } catch (err) {
    if (err instanceof ShareImportError) return fail(err.message, err.status)
    console.error("[public-handoff] Error:", err instanceof Error ? err.message : err)
    // Don't show visitors the host's key or configuration problems.
    if (err instanceof LlmError && err.kind === "busy") return fail(err.message, 503)
    return fail("Couldn't prepare the handoff. Please try again later.", 500)
  }
}
