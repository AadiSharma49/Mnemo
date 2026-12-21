import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { complete, LlmError } from "../src/lib/ai/llm"
import { isPrivateAddress } from "../src/lib/net-safety"
import { checkFields, DECISION_STATUSES } from "../src/lib/validate"

process.env.AI_ENABLED = "true"
const realFetch = globalThis.fetch
afterEach(() => {
  globalThis.fetch = realFetch
})

test("internal addresses are refused, including IPv6-mapped forms of them", () => {
  const blocked = [
    "127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1",
    "::1", "::", "fe80::1", "fd00::1",
    // what `new URL("https://[::ffff:127.0.0.1]").hostname` produces
    "::ffff:7f00:1", "::ffff:a9fe:a9fe", "::ffff:c0a8:101", "::ffff:127.0.0.1", "[::ffff:7f00:1]",
    "not-an-ip",
  ]
  for (const ip of blocked) assert.ok(isPrivateAddress(ip), ip)
  for (const ip of ["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "::ffff:808:808"]) assert.ok(!isPrivateAddress(ip), ip)
})

test("a redirect from the AI endpoint is not followed", async () => {
  let calls = 0
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
    calls++
    assert.equal(init.redirect, "manual")
    return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } })
  }) as typeof fetch
  await assert.rejects(
    complete({ provider: "openai", model: "m", apiKey: "k" }, { prompt: "hi" }),
    (e: unknown) => e instanceof LlmError && e.kind === "config"
  )
  assert.equal(calls, 1)
})

test("update input is validated", () => {
  const rules = { title: { text: 10 }, status: { oneOf: DECISION_STATUSES }, confidence: { number: [0, 1] as [number, number] } }
  assert.equal(checkFields({ title: "ok", status: "accepted", confidence: 0.5 }, rules), null)
  assert.equal(checkFields({}, rules), null)
  assert.match(checkFields({ title: 5 }, rules)!, /title/)
  assert.match(checkFields({ title: "   " }, rules)!, /title/)
  assert.match(checkFields({ title: "x".repeat(11) }, rules)!, /too long/)
  assert.match(checkFields({ status: "hacked" }, rules)!, /status/)
  assert.match(checkFields({ confidence: 7 }, rules)!, /confidence/)
  assert.match(checkFields({ confidence: "1" }, rules)!, /confidence/)
})
