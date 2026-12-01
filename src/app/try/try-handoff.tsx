"use client"

import * as React from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { HandoffReview } from "@/components/handoff/handoff-review"
import type { Handoff } from "@/lib/export/handoff"

export function TryHandoff({ usesAi }: { usesAi: boolean }) {
  const [input, setInput] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState("")
  const [result, setResult] = React.useState<{ handoff: Handoff; title: string; run: number } | null>(null)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = input.trim()
    // A single link is fetched; anything else is treated as the chat itself.
    const isLink = /^https?:\/\/\S+$/.test(value)
    setBusy(true)
    setError("")
    try {
      const res = await fetch("/api/public/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isLink ? { url: value } : { text: value }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Couldn't prepare the handoff. Please try again.")
      setResult((prev) => ({ handoff: data.handoff, title: data.title, run: (prev?.run ?? 0) + 1 }))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't prepare the handoff.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-3">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          rows={6}
          placeholder="https://chatgpt.com/share/…  or paste the chat here"
          aria-label="Share link or chat text"
        />
        <Button type="submit" disabled={busy || !input.trim()}>
          {busy ? "Reading the chat…" : "Make my handoff"}
        </Button>
        <p className="text-xs text-muted-foreground">
          {usesAi
            ? "Your chat is sent to an AI provider to write the briefing, and Mnemo doesn't save it."
            : "Mnemo reads your chat itself, without sending it to an AI service, and doesn't save it."}{" "}
          Don&apos;t paste anything confidential. ChatGPT and Gemini share links work; for Claude, paste the text.
        </p>
      </form>

      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}

      {result && (
        <div className="rounded-xl border bg-card p-6">
          <h2 className="font-semibold wrap-break-word">{result.title}</h2>
          <HandoffReview key={result.run} handoff={result.handoff} title={result.title} />
          <p className="mt-5 text-sm text-muted-foreground">
            Want to keep your chats and decisions? <Link href="/sign-up" className="underline">Create a free account</Link>.
          </p>
        </div>
      )}
    </div>
  )
}
