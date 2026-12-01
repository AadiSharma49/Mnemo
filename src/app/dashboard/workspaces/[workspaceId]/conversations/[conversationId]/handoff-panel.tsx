"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { HandoffReview } from "@/components/handoff/handoff-review"
import type { Handoff } from "@/lib/export/handoff"

/** "Continue in another AI" on a saved conversation. */
export function HandoffPanel({ conversationId, title }: { conversationId: string; title: string }) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")
  const [result, setResult] = React.useState<{ handoff: Handoff; model: string; run: number } | null>(null)

  async function prepare() {
    setBusy(true)
    setError("")
    try {
      const res = await fetch(`/api/conversations/${conversationId}/handoff`, { method: "POST" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Couldn't prepare the handoff. Please try again.")
      setResult((prev) => ({ handoff: data.handoff, model: data.model, run: (prev?.run ?? 0) + 1 }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't prepare the handoff.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border bg-card p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Continue in another AI</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn this chat into a briefing you can paste into Claude, ChatGPT or Gemini. You check it first.
          </p>
        </div>
        <Button size="sm" variant={result ? "outline" : "default"} onClick={prepare} disabled={busy}>
          {busy ? "Reading the chat…" : result ? "Prepare again" : "Prepare handoff"}
        </Button>
      </div>

      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}

      {result && <HandoffReview key={result.run} handoff={result.handoff} model={result.model} title={title} />}
    </div>
  )
}
