-- GraphRAG Performance & Vector Indexes for ElectropathyAI (Phase 0)
-- Safe & idempotent DDL script (can be re-run safely on PostgreSQL + pgvector)

-- 1. pgvector HNSW index for fast 768-d cosine similarity search on GraphEntity
CREATE INDEX IF NOT EXISTS idx_graph_entities_embedding_hnsw
  ON graph_entities USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 2. pgvector HNSW index for fast 768-d cosine similarity search on GraphCommunityReport
CREATE INDEX IF NOT EXISTS idx_graph_community_reports_embedding_hnsw
  ON graph_community_reports USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 3. PostgreSQL GIN Full-Text Search index on GraphEntity canonicalName + description
CREATE INDEX IF NOT EXISTS idx_graph_entities_fts_gin
  ON graph_entities USING gin (to_tsvector('simple', coalesce("canonicalName", '') || ' ' || coalesce(description, '')));

-- 4. Refresh planner statistics
ANALYZE graph_entities;
ANALYZE graph_relations;
ANALYZE graph_chunk_mentions;
ANALYZE graph_claims;
ANALYZE graph_communities;
ANALYZE graph_community_reports;
