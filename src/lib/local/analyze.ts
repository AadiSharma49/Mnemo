/**
 * Reads a chat with plain pattern rules, no AI. It picks out sentences the USER
 * wrote that look like decisions, rejections, facts, progress or open questions.
 * Every point is the user's own sentence, so nothing is invented; the trade-off
 * is that it only understands English and misses what is phrased unusually.
 */

import type { ExtractionResult } from "@/lib/ai/extraction"
import { lastMessages } from "@/lib/ai/handoff"
import type { Handoff, HandoffPoint, HandoffSectionId } from "@/lib/export/handoff"
import { stripImageLinks } from "@/lib/import/image-markdown"
import { redactSecrets } from "@/lib/redact"

interface Message {
  fromUser: boolean
  text: string
}

const SPEAKER = /^(user|you|me|human|assistant|ai|chatgpt|claude|gemini|copilot|perplexity|model)\s*(?:said)?\s*:\s*(.*)$/i
const USER_NAMES = new Set(["user", "you", "me", "human"])

/** Splits a transcript by speaker. Text without any speaker label counts as the user's. */
export function parseMessages(transcript: string): Message[] {
  const messages: Message[] = []
  let inCode = false
  for (const line of transcript.split("\n")) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode
      continue
    }
    if (inCode) continue
    const match = SPEAKER.exec(line.trim())
    if (match) {
      messages.push({ fromUser: USER_NAMES.has(match[1].toLowerCase()), text: match[2] })
    } else if (messages.length) {
      messages[messages.length - 1].text += "\n" + line
    } else {
      messages.push({ fromUser: true, text: line })
    }
  }
  return messages
}

const sentences = (text: string) =>
  text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^[-*>#\d.)\s]+/, "").trim())
    // Gemini share pages prefix each prompt with "You said".
    .map((s) => s.replace(/^you said:?\s+/i, ""))
    .filter((s) => s.length >= 12 && s.length <= 300 && !s.startsWith("["))

const REJECTED =
  /\b(rather than|instead of|ruled? out|too (expensive|slow|complex|hard)|(isn'?t|not) (available|an option|going to work))\b|\b(don'?t|do not|won'?t|will not|can'?t|cannot|not going to) (want|use|using|do|go|add|build|pay)\b|^(no|not)\b[ ,]/i
const DECIDED =
  /\b(let'?s (go with|use|do|keep|build|switch)|(we|i)('ll| will| am going to| are going to|'m going to|'re going to) (use|go|do|build|keep|switch|stick|choose|pick)|(we|i) (have )?(decided|chose|chosen|picked|settled on)|go(ing)? with|switch(ing)? to|final(ly)? (answer|choice|decision))\b/i
const SETUP =
  /\b(i am|i'm|we are|we're|i have|we have|i use|we use|i work|my (app|project|team|budget|stack|company|business|goal)|our (app|project|team|budget|stack|company)|budget|deadline|solo)\b/i
const DONE =
  /\b(i|we)('ve| have)? (created|added|built|made|fixed|finished|done|implemented|set up|deployed|tested|completed|installed|wrote|configured|connected)\b/i
const TODO = /\b((i|we) (still )?(need|have|should|must|want) to|still (need|unsure|not sure|stuck)|next (step|i|we)|todo)\b/i
const ASKING = /\?$|^(how|what|why|which|can|could|should|is|are|does|do|explain|tell me|help)\b/i

type Found = { section: HandoffSectionId; text: string; order: number }

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9+#.]{3,}/g) ?? [])

/** What a rejection is about, e.g. "SQLite" in "use Postgres instead of SQLite". */
function rejectedTerms(sentence: string): string[] {
  const matches = sentence.matchAll(/\b(?:instead of|rather than|not|no longer using|drop|remove)\s+([A-Za-z0-9+#.]{3,})/gi)
  return [...matches].map((m) => m[1].toLowerCase().replace(/\.$/, ""))
}

function analyze(transcript: string): Found[] {
  const found: Found[] = []
  const userSentences = parseMessages(transcript)
    .filter((m) => m.fromUser)
    .flatMap((m) => sentences(m.text))

  userSentences.forEach((text, order) => {
    const add = (section: HandoffSectionId) => found.push({ section, text, order })
    const question = text.endsWith("?")
    if (order === 0) add("goal")
    if (!question && REJECTED.test(text)) add("rejected")
    if (!question && DECIDED.test(text)) add("decision")
    else if (!question && DONE.test(text)) add("state")
    else if (order > 0 && !question && SETUP.test(text)) add("setup")
    if (!DECIDED.test(text) && (TODO.test(text) || (ASKING.test(text) && order > 0))) add("next")
  })

  // A later change of mind removes the earlier choice.
  const dropped = found.flatMap((f) => rejectedTerms(f.text).map((term) => ({ term, order: f.order })))
  const current = found.filter(
    (f) => f.section !== "decision" || !dropped.some((d) => d.order > f.order && words(f.text).has(d.term))
  )

  // Keep the most recent few of each kind.
  const seen = new Map<HandoffSectionId, number>()
  return current
    .reverse()
    .filter((f) => {
      const n = (seen.get(f.section) ?? 0) + 1
      seen.set(f.section, n)
      return n <= 8
    })
    .reverse()
}

export function localHandoff(content: string): Handoff {
  const { text, count } = redactSecrets(stripImageLinks(content))
  const points: HandoffPoint[] = analyze(text).map((f, i) => ({
    id: `p${i}`,
    section: f.section,
    text: f.text,
    quote: f.text,
    verified: true,
  }))
  return { points, tail: lastMessages(text), secretsRemoved: count, skippedParts: 0 }
}

const title = (s: string) => (s.length > 90 ? s.slice(0, 87).trimEnd() + "…" : s.replace(/[.!]+$/, ""))

export function localExtraction(content: string): ExtractionResult {
  const found = analyze(redactSecrets(stripImageLinks(content)).text)
  const decision = (f: Found, status: "accepted" | "rejected") => ({
    title: title(f.text),
    summary: f.text,
    status,
    // Pattern matches are guesses; the score says so.
    confidence: 0.5,
  })
  const rejectedOnly = found.filter(
    (f) => f.section === "rejected" && !found.some((o) => o.section === "decision" && o.order === f.order)
  )
  const open = found.filter((f) => f.section === "next")

  return {
    decisions: [
      ...found.filter((f) => f.section === "decision").map((f) => decision(f, "accepted")),
      ...rejectedOnly.map((f) => decision(f, "rejected")),
    ],
    actionItems: open
      .filter((f) => TODO.test(f.text) && !f.text.endsWith("?"))
      .map((f) => ({ title: title(f.text), description: f.text, priority: "medium" as const })),
    questions: open.filter((f) => f.text.endsWith("?")).map((f) => ({ question: f.text })),
  }
}
