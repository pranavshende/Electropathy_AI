import crypto from 'crypto';
import * as XLSX from 'xlsx';
import { prisma } from '../db/prisma.js';
import { KNOWLEDGE_COLLECTIONS, ragService } from './ragService.js';
import { graphExtractionService } from './graph/graphExtractionService.js';
import { incrementalGraphService } from './graph/incrementalGraphService.js';

export const LOCKED_CLINICAL_SAFETY_PREAMBLE = `LOCKED CLINICAL SAFETY PREAMBLE (IMMUTABLE):
- You are a Doctor-Facing Clinical Decision Support assistant only; never issue autonomous prescriptions.
- Never fabricate citations, dosages, clinical studies, or arbitrary % diagnostic confidence scores.
- Always surface acute emergency red flags prominently and preserve Patient PII redaction.`;

export class DatasetIngestionService {
  /**
   * Parses uploaded .xlsx, .csv, .json, or .txt into text chunks and stages as pending_review (ADMIN-09).
   */
  async stageUploadedDataset(params: {
    buffer: Buffer;
    originalName: string;
    mimeType: string;
    collectionType: string;
    evidenceClass: string;
    title?: string;
    sourceName: string;
    publicationDate?: string;
    documentType?: string;
    licenseInfo?: string;
    uploadedByAdminId: string;
  }) {
    if (!KNOWLEDGE_COLLECTIONS.includes(params.collectionType as any)) {
      throw new Error(`Invalid collectionType. Must be one of: ${KNOWLEDGE_COLLECTIONS.join(', ')}`);
    }
    if (!params.sourceName?.trim()) {
      throw new Error('Provenance sourceName is required.');
    }

    const contentHash = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const duplicate = await prisma.knowledgeDocument.findFirst({
      where: { contentHash, reviewStatus: { not: 'deprecated' } },
    });
    if (duplicate) {
      throw new Error(`Duplicate dataset already staged/published (${duplicate.fileName}).`);
    }

    const ext = params.originalName.split('.').pop()?.toLowerCase() || '';
    const extractedEntries = this.parseFileToChunks(params.buffer, ext);

    if (extractedEntries.length === 0) {
      throw new Error('No readable records or text chunks could be parsed from the uploaded file.');
    }

    // Check if an older version with the same fileName exists for version tracking
    const priorDoc = await prisma.knowledgeDocument.findFirst({
      where: { fileName: params.originalName },
      orderBy: { version: 'desc' },
    });

    const doc = await prisma.knowledgeDocument.create({
      data: {
        fileName: params.originalName,
        title: params.title?.trim() || params.originalName,
        fileType: ext,
        collectionType: params.collectionType,
        evidenceClass: params.evidenceClass || 'Class_II_A_Doctor_Curated',
        sourceName: params.sourceName.trim(),
        publicationDate: params.publicationDate?.trim() || null,
        documentType: params.documentType?.trim() || null,
        licenseInfo: params.licenseInfo?.trim() || null,
        contentHash,
        version: priorDoc ? priorDoc.version + 1 : 1,
        previousVersionId: priorDoc?.id || null,
        reviewStatus: 'pending_review', // Strictly staged until verified Doctor approves!
        uploadedByAdminId: params.uploadedByAdminId,
        status: 'parsed',
        totalChunks: extractedEntries.length,
      },
    });

    for (let i = 0; i < extractedEntries.length; i++) {
      const entry = extractedEntries[i]!;
      await prisma.knowledgeChunk.create({
        data: {
          documentId: doc.id,
          content: entry.content,
          category: entry.category || params.collectionType,
          collectionType: params.collectionType,
          evidenceClass: doc.evidenceClass,
          reviewStatus: 'pending_review',
          chunkIndex: i + 1,
          metadata: {
            ...entry.metadata,
            citation: `${params.sourceName.trim()} (${doc.fileName} #${i + 1})`,
          },
          isApproved: false,
          isEnabled: true,
        },
      });
    }

    return {
      document: doc,
      previewChunks: extractedEntries.slice(0, 5),
    };
  }

  private parseFileToChunks(buffer: Buffer, ext: string): Array<{ content: string; category?: string; metadata?: any }> {
    if (ext === 'json') {
      const parsed = JSON.parse(buffer.toString('utf-8'));
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      return arr
        .map((item: any) => ({
          category: item.category || item.collectionType,
          content:
            typeof item === 'string'
              ? item
              : item.content ||
                Object.entries(item)
                  .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
                  .join(' | '),
          metadata: typeof item === 'object' ? item : {},
        }))
        .filter((x) => x.content && x.content.trim().length > 5);
    }

    if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
      if (buffer.length > 5 * 1024 * 1024) {
        throw new Error('Spreadsheet file exceeds 5 MB safety limit.');
      }
      const workbook = XLSX.read(buffer, {
        type: 'buffer',
        cellFormula: false,
        cellHTML: false,
        cellNF: false,
        cellStyles: false,
        sheetRows: 5000, // Bound row count to mitigate SheetJS ReDoS / memory exhaustion
      });
      const rows: Array<{ content: string; category?: string; metadata?: any }> = [];
      for (const sheetName of workbook.SheetNames.slice(0, 20)) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        const jsonRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
        for (const r of jsonRows) {
          // Strip prototype-pollution keys (__proto__, constructor, prototype)
          const safeMeta: Record<string, any> = Object.create(null);
          const parts: string[] = [];
          for (const [k, v] of Object.entries(r)) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            if (v !== null && v !== undefined && String(v).trim() !== '') {
              const safeVal = String(v).slice(0, 1000);
              safeMeta[k] = safeVal;
              parts.push(`${k}: ${safeVal}`);
            }
          }
          const text = parts.join(' | ');
          if (text.length > 5) {
            rows.push({ category: sheetName, content: text.slice(0, 2000), metadata: { ...safeMeta } });
          }
        }
      }
      return rows;
    }

    // Overlapping sliding window chunker for plain text / Markdown / OCR text (~750 chars, 120 char overlap)
    const rawText = buffer.toString('utf-8').replace(/\r\n/g, '\n');
    const paragraphs = rawText
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter((p) => p.length > 20);
    const chunks: Array<{ content: string; category?: string; metadata?: any }> = [];
    for (const para of paragraphs) {
      if (para.length <= 900) {
        chunks.push({ content: para });
        continue;
      }
      let start = 0;
      while (start < para.length) {
        const end = Math.min(para.length, start + 750);
        const slice = para.slice(start, end).trim();
        if (slice.length > 30) chunks.push({ content: slice });
        if (end >= para.length) break;
        start += 630; // 120-char overlap preserves cross-boundary context
      }
    }
    return chunks;
  }

  /**
   * Doctor Verification Gate: approves staged dataset, generates pgvector embeddings, and publishes live.
   */
  async verifyAndPublishDocument(docId: string, doctorId: string, action: 'verify' | 'reject', reviewComments?: string) {
    const doc = await prisma.knowledgeDocument.findUnique({
      where: { id: docId },
      include: { chunks: true },
    });
    if (!doc) throw new Error('Knowledge document not found.');

    if (action === 'reject') {
      await prisma.$transaction([
        prisma.knowledgeDocument.update({
          where: { id: docId },
          data: {
            reviewStatus: 'deprecated',
            status: 'rejected',
            reviewedByDoctorId: doctorId,
            reviewComments: reviewComments || null,
            verifiedByDoctorId: doctorId,
            verifiedAt: new Date(),
          },
        }),
        prisma.knowledgeChunk.updateMany({
          where: { documentId: docId },
          data: { reviewStatus: 'deprecated', isApproved: false, isEnabled: false },
        }),
      ]);
      ragService.invalidateCache();
      return { status: 'rejected', indexedChunks: 0 };
    }

    await prisma.knowledgeDocument.update({
      where: { id: docId },
      data: {
        reviewStatus: 'verified',
        status: 'approved',
        reviewedByDoctorId: doctorId,
        reviewComments: reviewComments || null,
        verifiedByDoctorId: doctorId,
        verifiedAt: new Date(),
      },
    });

    await prisma.knowledgeChunk.updateMany({
      where: { documentId: docId },
      data: { reviewStatus: 'verified', isApproved: true, isEnabled: true },
    });

    for (const chunk of doc.chunks) {
      await ragService.indexChunkEmbedding(chunk.id, chunk.content);
    }

    let graphStats: any = null;
    try {
      graphStats = await graphExtractionService.indexDocumentToGraph(docId);
    } catch (err: any) {
      console.warn('[DATASET INGESTION] Non-fatal graph extraction warning:', err?.message || err);
    }

    return { status: 'verified', indexedChunks: doc.chunks.length, graphStats };
  }

  async rollbackDocument(docId: string) {
    const doc = await prisma.knowledgeDocument.findUnique({ where: { id: docId } });
    if (!doc) throw new Error('Knowledge document not found.');

    await prisma.knowledgeDocument.update({
      where: { id: docId },
      data: { reviewStatus: 'deprecated', status: 'rejected' },
    });
    await prisma.knowledgeChunk.updateMany({
      where: { documentId: docId },
      data: { reviewStatus: 'deprecated', isApproved: false, isEnabled: false },
    });

    if (doc.previousVersionId) {
      // Restored previous versions return cleanly to awaiting authorized medical review rather than bypassing review
      await prisma.knowledgeDocument.update({
        where: { id: doc.previousVersionId },
        data: { reviewStatus: 'pending_review', status: 'parsed' },
      });
      await prisma.knowledgeChunk.updateMany({
        where: { documentId: doc.previousVersionId },
        data: { reviewStatus: 'pending_review', isApproved: false, isEnabled: true },
      });
    }

    ragService.invalidateCache();
    let graphCleanup: any = null;
    try {
      graphCleanup = await incrementalGraphService.removeDocumentProvenance(docId);
    } catch (err: any) {
      console.warn('[DATASET INGESTION] Non-fatal graph provenance cleanup warning:', err?.message || err);
    }
    return { rolledBackFrom: docId, restoredVersionId: doc.previousVersionId || null, graphCleanup };
  }

  async listDatasets(reviewStatus?: string) {
    const where: any = {};
    if (reviewStatus === 'rejected') {
      where.status = 'rejected';
    } else if (reviewStatus && reviewStatus !== 'all') {
      where.reviewStatus = reviewStatus;
    }
    return prisma.knowledgeDocument.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  // --- Admin Prompt Governance (ADMIN-07) ---

  async getPrompts() {
    const configs = await prisma.systemPromptConfig.findMany({
      orderBy: [{ promptKey: 'asc' }, { version: 'desc' }],
    });
    return {
      lockedSafetyPreamble: LOCKED_CLINICAL_SAFETY_PREAMBLE,
      configs,
    };
  }

  async updatePromptConfig(promptKey: string, customInstructions: string, adminId: string) {
    if (!['consultation_copilot', 'general_knowledge'].includes(promptKey)) {
      throw new Error('promptKey must be consultation_copilot or general_knowledge');
    }
    if (!customInstructions?.trim()) {
      throw new Error('customInstructions cannot be empty.');
    }

    const latest = await prisma.systemPromptConfig.findFirst({
      where: { promptKey },
      orderBy: { version: 'desc' },
    });

    const nextVersion = latest ? latest.version + 1 : 1;

    await prisma.systemPromptConfig.updateMany({
      where: { promptKey, isActive: true },
      data: { isActive: false },
    });

    return prisma.systemPromptConfig.create({
      data: {
        promptKey,
        version: nextVersion,
        safetyPreamble: LOCKED_CLINICAL_SAFETY_PREAMBLE,
        customInstructions: customInstructions.trim(),
        isActive: true,
        updatedByAdminId: adminId,
      },
    });
  }

  async rollbackPromptConfig(promptKey: string, version: number) {
    const target = await prisma.systemPromptConfig.findUnique({
      where: { promptKey_version: { promptKey, version } },
    });
    if (!target) throw new Error('Target prompt version not found.');

    await prisma.systemPromptConfig.updateMany({
      where: { promptKey, isActive: true },
      data: { isActive: false },
    });

    return prisma.systemPromptConfig.update({
      where: { id: target.id },
      data: { isActive: true },
    });
  }
}

export const datasetIngestionService = new DatasetIngestionService();
