import { createHash } from "node:crypto"
import { DAY, HOUR, takeSlot, type Counter } from "@/lib/rate-limit"

/** Guard rails for the no-signup "try it" page, which spends the host's AI key. */

export const TRY_MAX_CHARS = 100_000
const PER_VISITOR_PER_HOUR = 3

export const isPublicTryEnabled = () => process.env.PUBLIC_TRY_ENABLED === "true"

/**
 * Counts one use. Returns a message for the visitor when a limit is reached.
 * Throws if usage can't be counted, so the free page never runs unmetered.
 */
export async function takeTrySlot(visitor: string, opts: { now?: number; counter?: Counter } = {}): Promise<string | null> {
  // The address itself is never stored.
  const id = createHash("sha256").update(visitor).digest("hex").slice(0, 32)
  if (!(await takeSlot(`try:${id}`, PER_VISITOR_PER_HOUR, HOUR, opts))) {
    return "You've used your free tries for this hour. Sign up to keep going."
  }
  const dailyLimit = Number(process.env.PUBLIC_TRY_DAILY_LIMIT) || 100
  if (!(await takeSlot("try:all", dailyLimit, DAY, opts))) {
    return "The free tries for today are used up. Sign up to keep going."
  }
  return null
}
