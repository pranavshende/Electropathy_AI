import { HybridChunkResult } from '../ragService.js';
import { CommunityReportDTO } from './communitySummaryService.js';
import { GraphEdgeDTO, GraphNodeDTO } from './types.js';

export interface ContextBuildInput {
  chunks: HybridChunkResult[];
  entities: Array<GraphNodeDTO & { hopDistance?: number; relevanceScore?: number }>;
  relations: GraphEdgeDTO[];
  communityReports: CommunityReportDTO[];
  maxContextTokens?: number;
}

export interface ContextSlotItem {
  slotId: string;
  sourceId: string;
  label: string;
}

export interface BuiltGraphContext {
  formattedChunks: string;
  formattedGraph: string;
  formattedCommunities: string;
  combinedContext: string;
  validCitationRefs: string[];
  chunkSlots: ContextSlotItem[];
  entitySlots: ContextSlotItem[];
  relationSlots: ContextSlotItem[];
  reportSlots: ContextSlotItem[];
  estimatedTokens: number;
}

/**
 * Packs retrieved Chunks, Entities/Relations, and Community Reports under fixed token budget slices:
 * 40% Chunks ([C#]) | 25% Entities & Relations ([E#]/[R#]) | 25% Community Reports ([CR#]) | 10% Instructions reserve
 */
export class GraphContextBuilder {
  build(input: ContextBuildInput): BuiltGraphContext {
    const maxTokens = Math.max(600, input.maxContextTokens ?? 2400);
    const charsPerToken = 4;

    const chunkCharBudget = Math.floor(maxTokens * 0.4 * charsPerToken);
    const graphCharBudget = Math.floor(maxTokens * 0.25 * charsPerToken);
    const commCharBudget = Math.floor(maxTokens * 0.25 * charsPerToken);

    const validRefs = new Set<string>();
    const chunkSlots: ContextSlotItem[] = [];
    const entitySlots: ContextSlotItem[] = [];
    const relationSlots: ContextSlotItem[] = [];
    const reportSlots: ContextSlotItem[] = [];

    // 1. Pack Chunks (40% budget)
    const chunkLines: string[] = [];
    let usedChunkChars = 0;
    for (let i = 0; i < input.chunks.length; i++) {
      const c = input.chunks[i]!;
      const slotId = `C${i + 1}`;
      const citeLabel = c.citation || c.id;
      const bodyMax = Math.min(700, Math.max(120, chunkCharBudget - usedChunkChars - 80));
      if (bodyMax < 120) break;

      const line = `[${slotId}] [CITE:${citeLabel} | ${c.collectionType} | ${c.evidenceClass}]: ${c.content.slice(0, bodyMax)}`;
      if (usedChunkChars + line.length > chunkCharBudget && chunkLines.length > 0) break;

      chunkLines.push(line);
      usedChunkChars += line.length + 1;
      chunkSlots.push({ slotId, sourceId: c.id, label: citeLabel });
      validRefs.add(slotId);
      validRefs.add(c.id);
      if (c.citation) validRefs.add(c.citation);
      if (c.metadata?.code) validRefs.add(String(c.metadata.code));
    }

    // 2. Pack Entities & Relation Triples (25% budget)
    const nodeById = new Map(input.entities.map((e) => [e.id, e]));
    const graphLines: string[] = [];
    let usedGraphChars = 0;

    for (let i = 0; i < Math.min(12, input.entities.length); i++) {
      const e = input.entities[i]!;
      const slotId = `E${i + 1}`;
      const line = `[${slotId}] ${e.canonicalName} (${e.entityType} | ${e.evidenceClass}): ${e.description.slice(0, 160)}`;
      if (usedGraphChars + line.length > Math.floor(graphCharBudget * 0.55) && graphLines.length > 0) break;

      graphLines.push(line);
      usedGraphChars += line.length + 1;
      entitySlots.push({ slotId, sourceId: e.id, label: e.canonicalName });
      validRefs.add(slotId);
      validRefs.add(e.canonicalName);
      if (e.metadata?.code) validRefs.add(String(e.metadata.code));
      if (e.metadata?.citation) validRefs.add(String(e.metadata.citation));
    }

    for (let i = 0; i < Math.min(15, input.relations.length); i++) {
      const r = input.relations[i]!;
      const srcName = nodeById.get(r.sourceEntityId)?.canonicalName || r.sourceEntityId;
      const tgtName = nodeById.get(r.targetEntityId)?.canonicalName || r.targetEntityId;
      const slotId = `R${i + 1}`;
      const line = `[${slotId}] ${srcName} --${r.relationType}--> ${tgtName} (${r.evidenceClass}): ${r.description.slice(0, 140)}`;
      if (usedGraphChars + line.length > graphCharBudget && graphLines.length > 0) break;

      graphLines.push(line);
      usedGraphChars += line.length + 1;
      relationSlots.push({ slotId, sourceId: r.id, label: `${srcName} -> ${tgtName}` });
      validRefs.add(slotId);
    }

    // 3. Pack Community Reports (25% budget)
    const commLines: string[] = [];
    let usedCommChars = 0;
    for (let i = 0; i < Math.min(6, input.communityReports.length); i++) {
      const cr = input.communityReports[i]!;
      const slotId = `CR${i + 1}`;
      const bodyMax = Math.min(480, Math.max(100, commCharBudget - usedCommChars - 60));
      if (bodyMax < 100) break;

      const line = `[${slotId}] ${cr.title} (L${cr.level} | ${cr.evidenceScope} | Rating:${cr.rating}): ${cr.summary.slice(0, bodyMax)}`;
      if (usedCommChars + line.length > commCharBudget && commLines.length > 0) break;

      commLines.push(line);
      usedCommChars += line.length + 1;
      reportSlots.push({ slotId, sourceId: cr.communityId, label: cr.title });
      validRefs.add(slotId);
      validRefs.add(cr.communityKey);
      validRefs.add(cr.title);
    }

    const formattedChunks = chunkLines.join('\n') || 'None';
    const formattedGraph = graphLines.join('\n') || 'None';
    const formattedCommunities = commLines.join('\n') || 'None';
    const combinedContext = [
      `VERIFIED CHUNKS:\n${formattedChunks}`,
      `KNOWLEDGE GRAPH ENTITIES & PATHWAYS:\n${formattedGraph}`,
      `COMMUNITY SUMMARIES:\n${formattedCommunities}`,
    ].join('\n\n');

    return {
      formattedChunks,
      formattedGraph,
      formattedCommunities,
      combinedContext,
      validCitationRefs: Array.from(validRefs),
      chunkSlots,
      entitySlots,
      relationSlots,
      reportSlots,
      estimatedTokens: Math.ceil(combinedContext.length / charsPerToken),
    };
  }
}

export const graphContextBuilder = new GraphContextBuilder();
