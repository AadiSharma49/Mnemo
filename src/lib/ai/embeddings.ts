import { fetchWithRetry } from "./fetch-retry"
import { aiEnabled, AI_OFF_MESSAGE } from "./mode"

/**
 * Text embeddings via Google's `gemini-embedding-001` model, cut to 768 dimensions,
 * used for semantic search over decisions. Retries transient failures.
 */

const EMBED_MODEL = "gemini-embedding-001"
export const EMBED_DIM = 768

export async function embedText(text: string): Promise<number[]> {
  if (!aiEnabled()) throw new Error(AI_OFF_MESSAGE)

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.")
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${apiKey}`
  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: `models/${EMBED_MODEL}`,
      content: { parts: [{ text: text.slice(0, 8000) }] },
      outputDimensionality: EMBED_DIM,
    }),
  })

  if (!res.ok) {
    const t = await res.text().catch(() => "")
    throw new Error(`Embedding API error (${res.status}): ${t.slice(0, 200)}`)
  }

  const data = await res.json()
  const values = data?.embedding?.values
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error("Embedding API returned no vector")
  }
  return values as number[]
}

/** Serialize a vector for a pgvector literal, e.g. "[0.1,0.2,...]". */
export function toVectorLiteral(vec: number[]): string {
  return `[${vec.join(",")}]`
}
