/** Small input checks for update routes, so bad input gets a clean 400 instead of a 500 or junk in the database. */

export const DECISION_STATUSES = ["pending", "accepted", "rejected", "deferred"] as const
export const ACTION_STATUSES = ["pending", "in_progress", "completed"] as const
export const PRIORITIES = ["low", "medium", "high"] as const
export const QUESTION_STATUSES = ["open", "resolved"] as const

/** Returns an error message, or null when `body` is acceptable. Fields left out are fine. */
export function checkFields(
  body: Record<string, unknown>,
  rules: Record<string, { oneOf: readonly string[] } | { text: number } | { number: [number, number] }>
): string | null {
  for (const [field, rule] of Object.entries(rules)) {
    const value = body[field]
    if (value === undefined) continue
    if ("oneOf" in rule && !(typeof value === "string" && rule.oneOf.includes(value))) {
      return `${field} must be one of: ${rule.oneOf.join(", ")}.`
    }
    if ("text" in rule) {
      if (typeof value !== "string" || !value.trim()) return `${field} must be non-empty text.`
      if (value.length > rule.text) return `${field} is too long (max ${rule.text} characters).`
    }
    if ("number" in rule) {
      const [min, max] = rule.number
      if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
        return `${field} must be a number between ${min} and ${max}.`
      }
    }
  }
  return null
}
