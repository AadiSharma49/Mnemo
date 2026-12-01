import assert from "node:assert/strict"
import { test } from "node:test"
import { complete } from "../src/lib/ai/llm"
import { handoffChat, extractChat } from "../src/lib/analysis"
import { localExtraction, localHandoff } from "../src/lib/local/analyze"

delete process.env.AI_ENABLED

const chat = `User: I want to build a booking app for barbers.
Assistant: You could use Firebase.
User: I'm a solo developer and my budget is small.
User: I don't want to use Firebase, it is too expensive.
User: Let's go with SQLite for now.
Assistant: I suggest Stripe for payments.
User: Actually we will use Postgres instead of SQLite.
User: I created the bookings table today.
User: How do I stop double bookings?
User: my password=SuperSecret123 should not appear`

test("rules pick out the user's own decisions, rejections and open questions", () => {
  const points = localHandoff(chat).points
  const of = (section: string) => points.filter((p) => p.section === section).map((p) => p.text).join(" | ")
  assert.match(of("goal"), /booking app/)
  assert.match(of("setup"), /solo developer/)
  assert.match(of("rejected"), /Firebase/)
  assert.match(of("decision"), /Postgres/)
  assert.doesNotMatch(of("decision"), /with SQLite for now/, "the replaced choice is dropped")
  assert.match(of("state"), /bookings table/)
  assert.match(of("next"), /double bookings/)
  assert.ok(!points.some((p) => /Stripe/.test(p.text)), "assistant suggestions are not decisions")
  assert.ok(!JSON.stringify(localHandoff(chat)).includes("SuperSecret123"))
})

test("extraction by rules returns decisions and questions", () => {
  const result = localExtraction(chat)
  assert.ok(result.decisions.some((d) => d.status === "accepted" && d.title.includes("Postgres")))
  assert.ok(result.decisions.some((d) => d.status === "rejected" && d.title.includes("Firebase")))
  assert.deepEqual(result.questions.map((q) => q.question), ["How do I stop double bookings?"])
})

test("with AI off nothing is sent anywhere", async () => {
  const realFetch = globalThis.fetch
  globalThis.fetch = (async () => {
    throw new Error("network used")
  }) as typeof fetch
  try {
    await extractChat("user", chat)
    await handoffChat(null, chat)
    await assert.rejects(complete({ provider: "openai", model: "m", apiKey: "k" }, { prompt: "hi" }), /turned off/)
  } finally {
    globalThis.fetch = realFetch
  }
})
