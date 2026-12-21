import { NextResponse } from "next/server"
import { clerkClient } from "@clerk/nextjs/server"
import { prisma } from "@/lib/prisma"
import { getOrCreateUser } from "@/lib/api-utils"

/**
 * DELETE — permanently deletes the signed-in user's account and everything in it
 * (workspaces, conversations, images, decisions, saved AI settings, usage counters),
 * then the sign-in account at Clerk. The caller must send their email as confirmation.
 */
export async function DELETE(request: Request) {
  let user
  try {
    user = await getOrCreateUser()
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  let body: { confirmEmail?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    /* handled below */
  }
  if (typeof body.confirmEmail !== "string" || body.confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json({ error: "Type your email address to confirm." }, { status: 400 })
  }

  try {
    // Related rows are removed by the database (ON DELETE CASCADE); usage counters have no link to the user.
    await prisma.$transaction([
      prisma.rateLimit.deleteMany({ where: { key: { endsWith: `:${user.id}` } } }),
      prisma.user.delete({ where: { id: user.id } }),
    ])
  } catch (err) {
    console.error("[account] delete failed:", err instanceof Error ? err.message : err)
    return NextResponse.json({ error: "Couldn't delete your data. Nothing was removed; please try again." }, { status: 500 })
  }

  try {
    await (await clerkClient()).users.deleteUser(user.clerkId)
  } catch (err) {
    // The data is already gone; only the sign-in record is left.
    console.error("[account] Clerk delete failed:", err instanceof Error ? err.message : err)
    return NextResponse.json(
      { error: "Your data was deleted, but removing your sign-in failed. Contact support to finish." },
      { status: 502 }
    )
  }
  return NextResponse.json({ success: true })
}
