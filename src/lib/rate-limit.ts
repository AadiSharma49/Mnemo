import { prisma } from "@/lib/prisma"
import { aiEnabled } from "@/lib/ai/mode"

/**
 * Fixed-window limits kept in the database, so they survive restarts and are
 * shared between server instances.
 */

export const HOUR = 3_600_000
export const DAY = 24 * HOUR

/** Adds one to a window's counter and returns the new total. */
export type Counter = (key: string, window: Date) => Promise<number>

const databaseCounter: Counter = async (key, window) => {
  // One atomic statement, so parallel requests can't slip past the limit.
  const rows = await prisma.$queryRaw<Array<{ count: number }>>`
    INSERT INTO "RateLimit" ("key", "window", "count") VALUES (${key}, ${window}, 1)
    ON CONFLICT ("key", "window") DO UPDATE SET "count" = "RateLimit"."count" + 1
    RETURNING "count"`
  // Tidy up old windows now and then.
  if (Math.random() < 0.01) {
    await prisma.rateLimit.deleteMany({ where: { window: { lt: new Date(Date.now() - 2 * DAY) } } }).catch(() => {})
  }
  return rows[0].count
}

/** True while `key` is within `limit` uses per window. Throws if the count can't be kept. */
export async function takeSlot(
  key: string,
  limit: number,
  windowMs: number,
  { now = Date.now(), counter = databaseCounter }: { now?: number; counter?: Counter } = {}
): Promise<boolean> {
  const window = new Date(Math.floor(now / windowMs) * windowMs)
  return (await counter(key, window)) <= limit
}

const hourly = {
  /** Model calls on the host's AI key. */
  ai: () => Number(process.env.AI_HOURLY_LIMIT) || 60,
  /** Embedding calls (search and indexing). */
  embed: () => Number(process.env.EMBED_HOURLY_LIMIT) || 300,
  /** "Is my model reachable?" pings. */
  check: () => 120,
}

/**
 * Returns a message for the user when they've hit a limit, else null.
 * People who connected their own model pay for it themselves, so `ai` skips them.
 */
export async function aiLimitMessage(userId: string, kind: keyof typeof hourly = "ai"): Promise<string | null> {
  if (!aiEnabled()) return null
  try {
    if (kind === "ai" && (await prisma.userAiSettings.findUnique({ where: { userId }, select: { id: true } }))) {
      return null
    }
    if (await takeSlot(`${kind}:${userId}`, hourly[kind](), HOUR)) return null
    return kind === "ai"
      ? "You've reached the hourly AI limit. Try again later, or connect your own key in Settings → AI Model."
      : "You've reached an hourly limit. Try again later."
  } catch (err) {
    // Signed-in users shouldn't be locked out because the counter is unavailable.
    console.error("[rate-limit] Not enforced:", err instanceof Error ? err.message : err)
    return null
  }
}
