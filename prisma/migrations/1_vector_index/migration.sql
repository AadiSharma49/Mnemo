-- Cosine index for semantic search (same as scripts/setup-vector.mjs).
CREATE INDEX IF NOT EXISTS "decision_embedding_idx" ON "Decision" USING hnsw ("embedding" vector_cosine_ops);
