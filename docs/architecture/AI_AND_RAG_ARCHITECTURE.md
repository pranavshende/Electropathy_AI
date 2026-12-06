# AI & RAG Architecture

## 1. Hybrid Retrieval Pipeline (`ragService.ts`)
- **8 Verified Collections**: `diseases_conditions`, `symptoms_findings`, `electropathy_literature`, `clinical_guidelines`, `contraindications_interactions`, `medical_investigations`, `diagnostic_criteria`, `emergency_red_flags`.
- **Two-Stage Governance**: Uploaded documents start as `pending_review` and are **excluded from live search** until explicitly verified by a `Doctor.canVerifyReferences === true` reviewer. Verified documents generate `pgvector` embeddings + PostgreSQL `tsvector` FTS indices.
- **Abstention & Grounding**: Unmatched queries abstain (`abstained: true`, `chunks: []`) rather than fabricating evidence; citation validators strip any ungrounded `[ID]` references and enforce **zero percentage confidence scores**.

## 2. Consultation Safety, PII Redaction & Consent Gate (`clinicalCopilotService.ts`)
- **PII Redaction (`piiRedactionService.ts`)**: Strips patient names, phone numbers, emails, patient codes (`PAT-...`), and addresses before outbound LLM calls.
- **Explicit External AI Consent (`v2.0`)**: Checks `ConsentRecord` (`consentType = 'ai_assisted_analysis'`). If missing or revoked (`granted === false`), outbound external LLM processing is bypassed cleanly using deterministic grounded Stage 3–6 fallback.
- **Staging Rule (`PendingExtraction`)**: Extracted symptoms, allergies, medications, and vitals never auto-mutate permanent clinical tables; they render as human-readable editable cards requiring clinician confirmation (`POST .../ai/extractions/:extId/confirm`).
- **Distinction Guarantee**: Standard clinical evidence (`Class I`) is separated from Count Cesare Mattei Electropathy literature (`Class II-A`/`II-B`) in prompts, structured responses, and exported PDFs.

## 3. Streaming & Report Extraction
- **SSE Events**: `started` -> `reference` -> `content` chunks -> `completed` (or `cancelled` on `AbortController` abort).
- **Lab Report Extraction (`documentAnalysisService.ts`)**: Anti-injection prompt framing ensures uploaded reports are treated strictly as untrusted data; extracted abnormal flags and measurements are stored on `MedicalDocument.aiAnalysisResult` solely as drafts for doctor review.
