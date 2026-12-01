import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getCurrentUserId } from "@/lib/api-utils"
import { LlmError } from "@/lib/ai/llm"
import { handoffChat } from "@/lib/analysis"
import { aiLimitMessage } from "@/lib/rate-limit"

// Long chats are read in several model calls.
export const maxDuration = 300

export async function POST(_request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  let userId: string
  try {
    userId = await getCurrentUserId()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  try {
    const { conversationId } = await params
    const conversation = await prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      select: { content: true },
    })
    if (!conversation) return NextResponse.json({ error: "Conversation not found" }, { status: 404 })

    const limited = await aiLimitMessage(userId)
    if (limited) return NextResponse.json({ error: limited }, { status: 429 })

    const { handoff, writtenBy } = await handoffChat(userId, conversation.content)
    return NextResponse.json({ handoff, model: writtenBy })
  } catch (err) {
    console.error("[handoff] Error:", err instanceof Error ? err.message : err)
    // Config/auth/busy errors are written for the user — show them; hide anything else.
    if (err instanceof LlmError && err.kind !== "bad-response") {
      return NextResponse.json({ error: err.message }, { status: err.kind === "busy" ? 503 : 400 })
    }
    return NextResponse.json({ error: "Couldn't prepare the handoff. Please try again." }, { status: 500 })
  }
}
