import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { parseExtraction, extractWithConfig } from "../src/lib/ai/extraction"
import { buildHandoff, isQuoted, parsePoints } from "../src/lib/ai/handoff"
import { complete, LlmError, type LlmConfig } from "../src/lib/ai/llm"
import { pickParts, splitParts } from "../src/lib/ai/split"
import { formatHandoff } from "../src/lib/export/handoff"
import { parseShareUrl } from "../src/lib/import/share-url"
import { takeTrySlot } from "../src/lib/public-try"
import { takeSlot, type Counter } from "../src/lib/rate-limit"
import { redactSecrets } from "../src/lib/redact"

process.env.AI_ENABLED = "true"
const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

const cfg: LlmConfig = { provider: "openai", model: "test-model", apiKey: "test" }

/** Stands in for the model: each call gets the next reply; the requests are recorded. */
function fakeModel(...replies: string[]) {
  const requests: string[] = []
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    requests.push(String(init.body))
    const content = replies[Math.min(requests.length - 1, replies.length - 1)]
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 })
  }) as typeof fetch
  return requests
}

function memoryCounter(): Counter {
  const counts = new Map<string, number>()
  return async (key, window) => {
    const id = `${key}@${window.getTime()}`
    counts.set(id, (counts.get(id) ?? 0) + 1)
    return counts.get(id)!
  }
}

test("secrets are masked and ordinary text is left alone", () => {
  const { text, count } = redactSecrets(
    "db postgres://admin:hunter2hunter2@db.example.com/app key sk-abcdefghijklmnopqrstuvwx"
  )
  assert.ok(!text.includes("hunter2") && !text.includes("sk-abcdef"))
  assert.equal(count, 2)
  assert.equal(redactSecrets("We chose Postgres for the app.").count, 0)
})

test("long chats are split without losing text, keeping the start and the end", () => {
  const long = "line of chat\n".repeat(40_000)
  assert.equal(splitParts(long).join(""), long)
  const { parts, skipped } = pickParts("FIRST\n" + long + "LAST")
  assert.equal(parts.length, 8)
  assert.ok(skipped > 0 && parts[0].startsWith("FIRST") && parts.at(-1)!.endsWith("LAST"))
})

test("a quote only counts when it really is in the chat", () => {
  assert.ok(isQuoted("Let's go with Supabase", "User: **Let’s** go with   Supabase."))
  assert.ok(!isQuoted("we chose MongoDB", "User: Let's go with Supabase."))
  assert.ok(!isQuoted("go", "go go go"))
})

test("model replies are parsed despite code fences; unknown sections are dropped", () => {
  assert.deepEqual(parseExtraction('```json\n{"decisions":[]}\n```').questions, [])
  assert.equal(parsePoints('{"points":[{"section":"decision","text":"A"},{"section":"x","text":"B"}]}').length, 1)
  assert.throws(() => parsePoints("sorry, no"))
})

test("handoff marks invented quotes and never sends secrets to the model", async () => {
  const requests = fakeModel(
    JSON.stringify({
      points: [
        { section: "decision", text: "Use Supabase", quote: "go with Supabase" },
        { section: "decision", text: "Use Mongo", quote: "we love MongoDB" },
      ],
    })
  )
  const handoff = await buildHandoff(cfg, "User: go with Supabase. password=SuperSecret123")
  assert.deepEqual(handoff.points.map((p) => p.verified), [true, false])
  assert.equal(handoff.secretsRemoved, 1)
  assert.ok(!requests.join("").includes("SuperSecret123"))
  assert.ok(formatHandoff({ title: "T", points: handoff.points }).includes("- Use Supabase"))
})

test("extraction reads past the first part and drops replaced decisions", async () => {
  const decision = (title: string) =>
    JSON.stringify({ decisions: [{ title, summary: "", status: "accepted", confidence: 1 }] })
  const requests = fakeModel(decision("Use SQLite"), decision("Use Postgres"), '{"keep":[1]}')
  const result = await extractWithConfig(cfg, "filler\n".repeat(5000))
  assert.equal(requests.length, 3)
  assert.deepEqual(result.decisions.map((d) => d.title), ["Use Postgres"])
})

test("an unavailable model gives an actionable error", async () => {
  globalThis.fetch = (async () => new Response("gone", { status: 404 })) as typeof fetch
  await assert.rejects(complete(cfg, { prompt: "hi" }), (e: unknown) => e instanceof LlmError && e.kind === "config")
})

test("limits count per window", async () => {
  const counter = memoryCounter()
  const at = (now: number) => takeSlot("k", 2, 1000, { now, counter })
  assert.deepEqual([await at(0), await at(1), await at(2), await at(1000)], [true, true, false, true])
})

test("free tries stop at three per visitor and fail closed without a counter", async () => {
  const counter = memoryCounter()
  const results = []
  for (let i = 0; i < 4; i++) results.push(await takeTrySlot("1.2.3.4", { now: 0, counter }))
  assert.deepEqual(results.map(Boolean), [false, false, false, true])
  await assert.rejects(
    takeTrySlot("1.2.3.4", {
      counter: async () => {
        throw new Error("database down")
      },
    })
  )
})

test("only known https share links are fetched", () => {
  assert.equal(parseShareUrl("https://chatgpt.com/share/6acf0720-5a8c").source, "chatgpt")
  for (const bad of ["http://chatgpt.com/share/6acf0720-5a8c", "https://169.254.169.254/x", "https://chatgpt.com.evil.test/share/6acf0720-5a8c"]) {
    assert.throws(() => parseShareUrl(bad), bad)
  }
})
