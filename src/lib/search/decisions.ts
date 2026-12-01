import { prisma } from "@/lib/prisma"
import { embedText, toVectorLiteral } from "@/lib/ai/embeddings"
import { aiEnabled } from "@/lib/ai/mode"

/**
 * Semantic search over a user's decisions using pgvector cosine similarity.
 *
 * Shared by the dashboard search route (Clerk session auth) and the MCP route
 * (API-key auth) so ranking behaviour stays identical everywhere. Only rows
 * that already have an embedding are searchable — un-embedded decisions are
 * skipped until the backfill runs.
 */

export interface DecisionSearchResult {
  id: string
  title: string
  summary: string
  status: string
  workspaceId: string
  similarity: number
}

export async function searchDecisions(
  userId: string,
  query: string,
  opts?: { workspaceId?: string; limit?: number }
): Promise<DecisionSearchResult[]> {
  if (!aiEnabled()) return searchByWords(userId, query, opts)

  const vec = await embedText(query)
  const literal = toVectorLiteral(vec)
  const limit = Math.min(Math.max(opts?.limit ?? 10, 1), 50)

  const rows = opts?.workspaceId
    ? await prisma.$queryRawUnsafe(
        `SELECT id, title, summary, status, "workspaceId",
                1 - (embedding <=> $1::vector) AS similarity
         FROM "Decision"
         WHERE "userId" = $2 AND "workspaceId" = $3 AND embedding IS NOT NULL
         ORDER BY embedding <=> $1::vector
         LIMIT ${limit}`,
        literal,
        userId,
        opts.workspaceId
      )
    : await prisma.$queryRawUnsafe(
        `SELECT id, title, summary, status, "workspaceId",
                1 - (embedding <=> $1::vector) AS similarity
         FROM "Decision"
         WHERE "userId" = $2 AND embedding IS NOT NULL
         ORDER BY embedding <=> $1::vector
         LIMIT ${limit}`,
        literal,
        userId
      )

  return rows as DecisionSearchResult[]
}

/** Used while AI is off: ranks decisions by how many of the query's words they contain. */
async function searchByWords(
  userId: string,
  query: string,
  opts?: { workspaceId?: string; limit?: number }
): Promise<DecisionSearchResult[]> {
  const terms = [...new Set(query.toLowerCase().match(/[a-z0-9+#]{3,}/g) ?? [query.toLowerCase()])]
  const rows = await prisma.decision.findMany({
    where: {
      userId,
      ...(opts?.workspaceId ? { workspaceId: opts.workspaceId } : {}),
      OR: terms.flatMap((t) => [
        { title: { contains: t, mode: "insensitive" as const } },
        { summary: { contains: t, mode: "insensitive" as const } },
      ]),
    },
    select: { id: true, title: true, summary: true, status: true, workspaceId: true },
    orderBy: { createdAt: "desc" },
    take: 200,
  })
  return rows
    .map((r) => {
      const text = `${r.title} ${r.summary}`.toLowerCase()
      return { ...r, similarity: terms.filter((t) => text.includes(t)).length / terms.length }
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, Math.min(Math.max(opts?.limit ?? 10, 1), 50))
}
