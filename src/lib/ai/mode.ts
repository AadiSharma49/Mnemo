/**
 * AI is OFF unless the host turns it on. While off, nothing is sent to any AI
 * service: Mnemo's own rules (`lib/local`) do the reading instead.
 */
export const aiEnabled = () => process.env.AI_ENABLED === "true"

export const AI_OFF_MESSAGE = "AI is turned off on this server."

export const RULES_LABEL = "Mnemo's built-in rules (no AI)"
