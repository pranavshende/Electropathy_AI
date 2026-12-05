-- Performance Indexes for Electropathy AI Clinical CDSS
-- Safe & idempotent DDL script (can be re-run safely)

-- 1. pgvector HNSW index for fast cosine similarity search on 768-d embeddings
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_hnsw
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 2. PostgreSQL GIN Full-Text Search index matching ragService.ts to_tsvector('english', content)
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_content_fts_gin
  ON knowledge_chunks USING gin (to_tsvector('english', content));

-- 3. Composite index on otp_verifications for fast 2FA OTP lookup by mobile + active state
CREATE INDEX IF NOT EXISTS idx_otp_verifications_mobile_active_created
  ON otp_verifications ("mobileNumber", "isUsed", "createdAt" DESC);

-- 4. Refresh planner statistics
ANALYZE knowledge_chunks;
ANALYZE patients;
ANALYZE consultations;
ANALYZE otp_verifications;
