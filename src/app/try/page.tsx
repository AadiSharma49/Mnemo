import { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { LogoMark } from "@/components/brand/logo"
import { APP_NAME } from "@/lib/constants"
import { isPublicTryEnabled } from "@/lib/public-try"
import { TryHandoff } from "./try-handoff"
import { aiEnabled } from "@/lib/ai/mode"

// The on/off switch is read when the page is requested, not when the app is built.
export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: "Continue any AI chat in another AI",
  description: "Paste a shared chat and get a checked briefing for Claude, ChatGPT or Gemini. No account needed.",
}

export default function TryPage() {
  if (!isPublicTryEnabled()) notFound()

  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <Link href="/" className="inline-flex items-center gap-2 font-semibold">
        <LogoMark className="h-6 w-6" />
        {APP_NAME}
      </Link>
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Continue your AI chat in another AI</h1>
        <p className="mt-2 text-muted-foreground">
          Paste a share link or the chat itself. You get a briefing to paste into Claude, ChatGPT or Gemini, and you
          check every point first. No account needed.
        </p>
      </div>
      <TryHandoff usesAi={aiEnabled()} />
    </main>
  )
}
