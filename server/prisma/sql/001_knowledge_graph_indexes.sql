-- Versioned PostgreSQL + pgvector Performance & Multilingual Retrieval Indexes
-- Safe & idempotent: uses IF NOT EXISTS

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. HNSW approximate nearest-neighbor cosine index for 768-dim Gemini embeddings
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_hnsw
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 2. Devanagari (Hindi/Marathi) + Remedy Code ('S1', 'C10', 'A.P.P.') simple GIN FTS index
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_content_simple_gin
  ON knowledge_chunks USING gin (to_tsvector('simple', content));

-- 3. Fast exact code lookup on metadata->>'code'
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_meta_code
  ON knowledge_chunks ((metadata->>'code'))
  WHERE metadata->>'code' IS NOT NULL;

-- 4. Fuzzy trigram index on multilingual synonym dictionary terms
CREATE INDEX IF NOT EXISTS idx_medical_term_synonyms_trgm
  ON medical_term_synonyms USING gin (term gin_trgm_ops);
