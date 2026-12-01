/**
 * Guard rails for the no-signup "try it" page, which spends the host's AI key.
 *
 * The counters live in memory: they reset on restart and each serverless
 * instance keeps its own, so they slow abuse down but are not a hard budget.
 * Set a spending limit with the AI provider as well.
 */

export const TRY_MAX_CHARS = 100_000
const PER_VISITOR_PER_HOUR = 3

export const isPublicTryEnabled = () => process.env.PUBLIC_TRY_ENABLED === "true"

const visitors = new Map<string, number[]>()
let day = ""
let usedToday = 0

/** Counts one use. Returns a message for the visitor when a limit is reached. */
export function takeTrySlot(visitor: string, now = Date.now()): string | null {
  const today = new Date(now).toISOString().slice(0, 10)
  if (today !== day) {
    day = today
    usedToday = 0
    visitors.clear()
  }
  const dailyLimit = Number(process.env.PUBLIC_TRY_DAILY_LIMIT) || 100
  if (usedToday >= dailyLimit) return "The free tries for today are used up. Sign up to keep going."

  const recent = (visitors.get(visitor) ?? []).filter((t) => now - t < 3_600_000)
  if (recent.length >= PER_VISITOR_PER_HOUR) return "You've used your free tries for this hour. Sign up to keep going."

  visitors.set(visitor, [...recent, now])
  usedToday += 1
  return null
}
