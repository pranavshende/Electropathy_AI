import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { multilingualNlpService } from '../multilingualNlpService.js';
import { ragService } from '../ragService.js';
import { DOCTOR_APPROVED_DATASET } from '../knowledgeData.js';
import { CORE_ELECTROPATHY_REMEDIES } from '../../data/electropathy/index.js';
import {
  DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS,
  INVESTIGATIONS_CORPUS_CHUNKS,
} from '../../data/clinical/diagnosticsLabsCorpus.js';
import {
  CLINICAL_GUIDELINES_CORPUS_CHUNKS,
  CONTRAINDICATIONS_CORPUS_CHUNKS,
  EMERGENCY_RED_FLAGS_CORPUS_CHUNKS,
} from '../../data/clinical/guidelinesSafetyCorpus.js';
import { coreGraphSeeder } from './coreGraphSeeder.js';
import {
  GraphEdgeDTO,
  GraphNodeDTO,
  GraphPathDTO,
  GraphPathStep,
  LinkedGraphChunk,
  LinkedSeedEntity,
  LocalTraversalResult,
} from './types.js';

export interface LocalTraversalOptions {
  maxHops?: number;
  seedLimit?: number;
  maxVisitedNodes?: number;
  minEdgeWeight?: number;
  includePendingForReview?: boolean;
  useInMemoryOnly?: boolean;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function escapeRegExp(val: string): string {
  return val.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class GraphTraversalService {
  private inMemoryVecCache = new Map<string, number[]>();

  private getInMemoryVector(node: GraphNodeDTO): number[] {
    const existing = this.inMemoryVecCache.get(node.id);
    if (existing) return existing;
    const text = `${node.canonicalName} ${node.entityType} ${node.aliases.slice(0, 12).join(' ')} ${node.description}`;
    const vec = ragService.deterministicEmbedding(text);
    this.inMemoryVecCache.set(node.id, vec);
    return vec;
  }

  private scoreLexicalEntityMatch(
    node: GraphNodeDTO,
    cleanQuery: string,
    expandedLower: string,
    nlpEntities: { organs: string[]; symptoms: string[]; remedies: string[] }
  ): { score: number; source: 'exact_code' | 'alias' | null } {
    const code = String(node.metadata?.code || '').trim();
    if (code) {
      const codeNorm = code.replace(/\./g, '');
      const codeRe = new RegExp(`(^|[^a-z0-9])${escapeRegExp(code)}([^a-z0-9]|$)`, 'i');
      const normRe = new RegExp(`(^|[^a-z0-9])${escapeRegExp(codeNorm)}([^a-z0-9]|$)`, 'i');
      if (codeRe.test(cleanQuery) || normRe.test(cleanQuery.replace(/\./g, ''))) {
        return { score: 0.96, source: 'exact_code' };
      }
      if (nlpEntities.remedies.some((r) => r.replace(/\./g, '').toUpperCase() === codeNorm.toUpperCase())) {
        return { score: 0.88, source: 'exact_code' };
      }
    }

    const canonicalLower = node.canonicalName.toLowerCase();
    if (canonicalLower.length >= 4 && (cleanQuery.includes(canonicalLower) || expandedLower.includes(canonicalLower))) {
      return { score: 0.9, source: 'alias' };
    }

    let bestAliasScore = 0;
    for (const rawAlias of node.aliases) {
      const alias = rawAlias.toLowerCase().trim();
      if (alias.length < 2) continue;

      // Exact boundary match for short ASCII codes/terms to avoid substring false positives
      if (/^[a-z0-9.-]+$/i.test(alias) && alias.length <= 5) {
        const re = new RegExp(`(^|[^a-z0-9])${escapeRegExp(alias)}([^a-z0-9]|$)`, 'i');
        if (re.test(cleanQuery)) {
          bestAliasScore = Math.max(bestAliasScore, 0.86);
        }
        continue;
      }

      if (cleanQuery.includes(alias) || expandedLower.includes(alias)) {
        const lenBonus = Math.min(0.14, alias.length * 0.008);
        bestAliasScore = Math.max(bestAliasScore, 0.78 + lenBonus);
      }
    }

    if (bestAliasScore > 0) {
      return { score: Math.min(0.95, bestAliasScore), source: 'alias' };
    }

    // Check extracted symptom/organ canonical matches
    if (
      node.entityType === 'ORGAN_SYSTEM' &&
      nlpEntities.organs.some((o) => canonicalLower.includes(o.toLowerCase()))
    ) {
      return { score: 0.76, source: 'alias' };
    }

    return { score: 0, source: null };
  }

  private async loadGraphFromDb(includePending: boolean): Promise<{
    nodes: GraphNodeDTO[];
    edges: GraphEdgeDTO[];
  } | null> {
    if (!dbCircuitBreaker.isDbAvailable()) return null;
    try {
      const allowedStatuses = includePending ? ['verified', 'pending_review'] : ['verified'];
      const [dbNodes, dbEdges] = await Promise.all([
        prisma.graphEntity.findMany({
          where: { reviewStatus: { in: allowedStatuses } },
        }),
        prisma.graphRelation.findMany({
          where: { reviewStatus: { in: allowedStatuses } },
        }),
      ]);

      if (dbNodes.length === 0) return null;

      dbCircuitBreaker.recordSuccess();
      return {
        nodes: dbNodes.map((n) => ({
          id: n.id,
          canonicalName: n.canonicalName,
          normalizedKey: n.normalizedKey,
          entityType: n.entityType as any,
          description: n.description,
          aliases: Array.isArray(n.aliases) ? (n.aliases as string[]) : [],
          evidenceClass: n.evidenceClass,
          reviewStatus: n.reviewStatus as any,
          degree: n.degree,
          isHubSuppressed: n.isHubSuppressed,
          metadata: (n.metadata as Record<string, any>) || {},
          embeddingModel: n.embeddingModel || undefined,
          graphVersion: n.graphVersion,
        })),
        edges: dbEdges.map((e) => ({
          id: e.id,
          sourceEntityId: e.sourceEntityId,
          targetEntityId: e.targetEntityId,
          relationType: e.relationType as any,
          description: e.description,
          weight: e.weight,
          confidence: e.confidence,
          evidenceClass: e.evidenceClass,
          reviewStatus: e.reviewStatus as any,
          sourceChunkIds: Array.isArray(e.sourceChunkIds) ? (e.sourceChunkIds as string[]) : [],
          sourceDocIds: Array.isArray(e.sourceDocIds) ? (e.sourceDocIds as string[]) : [],
          metadata: (e.metadata as Record<string, any>) || {},
          graphVersion: e.graphVersion,
        })),
      };
    } catch (err) {
      dbCircuitBreaker.recordError(err);
      return null;
    }
  }

  /**
   * Resolves query text (EN/HI/MR/Hinglish) to verified seed GraphEntity nodes using
   * exact codes, multilingual aliases, and 768-d vector cosine similarity.
   */
  async linkEntities(
    query: string,
    options?: LocalTraversalOptions & {
      graphNodes?: GraphNodeDTO[];
    }
  ): Promise<{
    seeds: LinkedSeedEntity[];
    expandedQuery: string;
    source: 'postgres' | 'in_memory';
    nodes: GraphNodeDTO[];
    edges?: GraphEdgeDTO[];
  }> {
    const cleanQuery = query.toLowerCase().trim();
    const nlp = multilingualNlpService.expandQuery(query);
    const expandedQuery = `${query} ${nlp.normalizedEnglishQuery} ${nlp.searchKeywords.join(' ')}`.trim();
    const expandedLower = expandedQuery.toLowerCase();

    const includePending = Boolean(options?.includePendingForReview);
    const seedLimit = Math.min(12, Math.max(1, options?.seedLimit ?? 6));

    let source: 'postgres' | 'in_memory' = 'in_memory';
    let nodes: GraphNodeDTO[] = [];
    let edges: GraphEdgeDTO[] | undefined;

    if (!options?.useInMemoryOnly && !options?.graphNodes) {
      const dbGraph = await this.loadGraphFromDb(includePending);
      if (dbGraph) {
        source = 'postgres';
        nodes = dbGraph.nodes;
        edges = dbGraph.edges;
      }
    }

    if (nodes.length === 0) {
      const snap = coreGraphSeeder.getCachedSnapshot();
      const allowed = includePending ? new Set(['verified', 'pending_review']) : new Set(['verified']);
      nodes = options?.graphNodes || snap.nodes.filter((n) => allowed.has(n.reviewStatus));
      edges = snap.edges.filter((e) => allowed.has(e.reviewStatus));
    }

    // Semantic similarity scores from PostgreSQL pgvector (when DB-backed) or in-memory 768-d vectors
    const semanticScoreMap = new Map<string, number>();
    if (source === 'postgres') {
      try {
        const { vector } = await ragService.generateEmbeddingWithMeta(expandedQuery);
        const vecLiteral = `[${vector.join(',')}]`;
        const allowedStatuses = includePending ? ['verified', 'pending_review'] : ['verified'];
        const semRows = await prisma.$queryRawUnsafe<Array<{ id: string; sim: number }>>(
          `SELECT id, 1 - (embedding <=> $1::vector) AS sim
           FROM graph_entities
           WHERE "reviewStatus" = ANY($2::text[])
             AND embedding IS NOT NULL
           ORDER BY embedding <=> $1::vector ASC
           LIMIT 20`,
          vecLiteral,
          allowedStatuses
        );
        for (const r of semRows) {
          semanticScoreMap.set(r.id, Number(r.sim || 0));
        }
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    } else {
      const queryVec = ragService.deterministicEmbedding(expandedQuery);
      for (const node of nodes) {
        const sim = cosineSimilarity(queryVec, this.getInMemoryVector(node));
        if (sim > 0.25) semanticScoreMap.set(node.id, sim);
      }
    }

    const candidates: LinkedSeedEntity[] = [];
    for (const node of nodes) {
      if (node.isHubSuppressed) continue;

      const lex = this.scoreLexicalEntityMatch(node, cleanQuery, expandedLower, nlp.entities);
      const sem = semanticScoreMap.get(node.id) || 0;

      // Require meaningful semantic similarity if no lexical/alias match exists
      const semThreshold = source === 'postgres' ? 0.62 : 0.42;
      if (lex.score === 0 && sem < semThreshold) continue;

      let matchScore = 0;
      let matchSource: LinkedSeedEntity['matchSource'] = 'semantic';
      if (lex.score > 0 && sem >= 0.3) {
        matchScore = Math.min(1, lex.score * 0.78 + sem * 0.28);
        matchSource = lex.source === 'exact_code' ? 'exact_code' : 'hybrid';
      } else if (lex.score > 0) {
        matchScore = lex.score;
        matchSource = lex.source!;
      } else {
        matchScore = sem * 0.85;
        matchSource = 'semantic';
      }

      if (matchScore >= 0.38) {
        candidates.push({ entity: node, matchScore: Math.round(matchScore * 1000) / 1000, matchSource });
      }
    }

    candidates.sort((a, b) => b.matchScore - a.matchScore);
    return {
      seeds: candidates.slice(0, seedLimit),
      expandedQuery,
      source,
      nodes,
      edges,
    };
  }

  /**
   * Executes bounded 1-2 hop graph traversal from linked seed entities with hub-degree damping
   * and returns structured multi-hop paths + linked KnowledgeChunk citations.
   */
  async traverseLocalGraph(query: string, options?: LocalTraversalOptions): Promise<LocalTraversalResult> {
    const cleanQuery = query.trim();
    if (!cleanQuery) {
      return {
        query,
        expandedQuery: '',
        source: 'in_memory',
        seedEntities: [],
        visitedNodes: [],
        traversedEdges: [],
        graphPaths: [],
        linkedChunks: [],
        abstained: true,
        abstentionReason: 'Empty clinical query.',
      };
    }

    const maxHops = Math.min(3, Math.max(1, options?.maxHops ?? 2));
    const maxVisitedNodes = Math.min(80, Math.max(10, options?.maxVisitedNodes ?? 35));
    const minEdgeWeight = options?.minEdgeWeight ?? 0.5;

    const linked = await this.linkEntities(cleanQuery, options);
    if (linked.seeds.length === 0) {
      return {
        query,
        expandedQuery: linked.expandedQuery,
        source: linked.source,
        seedEntities: [],
        visitedNodes: [],
        traversedEdges: [],
        graphPaths: [],
        linkedChunks: [],
        abstained: true,
        abstentionReason: 'No verified clinical or Electropathy entities matched this query.',
      };
    }

    const nodeById = new Map<string, GraphNodeDTO>(linked.nodes.map((n) => [n.id, n]));
    const edges = (linked.edges || []).filter((e) => e.weight >= minEdgeWeight);

    // Build undirected adjacency list so traversal can walk Symptom <-> State <-> Remedy <-> Contraindication
    const adj = new Map<string, Array<{ edge: GraphEdgeDTO; neighborId: string }>>();
    for (const e of edges) {
      if (!nodeById.has(e.sourceEntityId) || !nodeById.has(e.targetEntityId)) continue;
      const listOut = adj.get(e.sourceEntityId) || [];
      listOut.push({ edge: e, neighborId: e.targetEntityId });
      adj.set(e.sourceEntityId, listOut);

      const listIn = adj.get(e.targetEntityId) || [];
      listIn.push({ edge: e, neighborId: e.sourceEntityId });
      adj.set(e.targetEntityId, listIn);
    }

    const visitedMap = new Map<string, { node: GraphNodeDTO; hopDistance: number; relevanceScore: number }>();
    const traversedEdgesMap = new Map<string, GraphEdgeDTO>();
    const collectedPaths: GraphPathDTO[] = [];

    interface QueueItem {
      entityId: string;
      hops: number;
      score: number;
      pathNodes: string[];
      pathEdges: GraphEdgeDTO[];
      steps: GraphPathStep[];
    }

    const queue: QueueItem[] = [];
    for (const seed of linked.seeds) {
      visitedMap.set(seed.entity.id, {
        node: seed.entity,
        hopDistance: 0,
        relevanceScore: seed.matchScore,
      });
      queue.push({
        entityId: seed.entity.id,
        hops: 0,
        score: seed.matchScore,
        pathNodes: [seed.entity.canonicalName],
        pathEdges: [],
        steps: [],
      });
    }

    while (queue.length > 0 && visitedMap.size < maxVisitedNodes) {
      const current = queue.shift()!;
      if (current.hops >= maxHops) continue;

      const currentNode = nodeById.get(current.entityId);
      if (!currentNode) continue;

      const neighbors = (adj.get(current.entityId) || [])
        .slice()
        .sort((a, b) => b.edge.weight - a.edge.weight);

      for (const { edge, neighborId } of neighbors) {
        const neighbor = nodeById.get(neighborId);
        if (!neighbor || neighbor.isHubSuppressed) continue;

        // Avoid cyclic backtrack within the same path
        if (current.pathNodes.includes(neighbor.canonicalName)) continue;

        const hopDecay = current.hops === 0 ? 0.85 : 0.65;
        const degreePenalty = 1 / Math.sqrt(Math.max(1, neighbor.degree) + 1);
        const safetyBoost =
          neighbor.entityType === 'CONTRAINDICATION' || neighbor.entityType === 'RED_FLAG' ? 1.25 : 1.0;
        const nextScore = Math.round(current.score * edge.weight * hopDecay * degreePenalty * safetyBoost * 1000) / 1000;

        if (nextScore < 0.12) continue;

        traversedEdgesMap.set(edge.id, edge);
        const nextSteps: GraphPathStep[] = [
          ...current.steps,
          {
            fromId: currentNode.id,
            fromName: currentNode.canonicalName,
            fromType: currentNode.entityType,
            relationType: edge.relationType,
            toId: neighbor.id,
            toName: neighbor.canonicalName,
            toType: neighbor.entityType,
            weight: edge.weight,
            evidenceClass: edge.evidenceClass,
          },
        ];

        const nextPathNodes = [...current.pathNodes, neighbor.canonicalName];
        const nextPathEdges = [...current.pathEdges, edge];

        collectedPaths.push({
          hops: current.hops + 1,
          score: nextScore,
          nodes: nextPathNodes,
          edges: nextPathEdges.map((pe) => pe.relationType),
          evidenceClasses: Array.from(new Set(nextPathEdges.map((pe) => pe.evidenceClass))),
          steps: nextSteps,
        });

        const prevVisited = visitedMap.get(neighborId);
        if (!prevVisited || nextScore > prevVisited.relevanceScore) {
          visitedMap.set(neighborId, {
            node: neighbor,
            hopDistance: current.hops + 1,
            relevanceScore: nextScore,
          });
        }

        if (current.hops + 1 < maxHops && visitedMap.size < maxVisitedNodes) {
          queue.push({
            entityId: neighborId,
            hops: current.hops + 1,
            score: nextScore,
            pathNodes: nextPathNodes,
            pathEdges: nextPathEdges,
            steps: nextSteps,
          });
        }
      }
    }

    const visitedNodes = Array.from(visitedMap.values())
      .sort((a, b) => a.hopDistance - b.hopDistance || b.relevanceScore - a.relevanceScore)
      .map((v) => ({
        ...v.node,
        hopDistance: v.hopDistance,
        relevanceScore: v.relevanceScore,
      }));

    const graphPaths = collectedPaths
      .sort((a, b) => b.score - a.score || a.hops - b.hops)
      .slice(0, 15);

    const linkedChunks = await this.resolveLinkedChunks(
      visitedNodes,
      linked.source === 'postgres'
    );

    return {
      query,
      expandedQuery: linked.expandedQuery,
      source: linked.source,
      seedEntities: linked.seeds,
      visitedNodes,
      traversedEdges: Array.from(traversedEdgesMap.values()),
      graphPaths,
      linkedChunks,
      abstained: false,
    };
  }

  private async resolveLinkedChunks(entities: GraphNodeDTO[], useDb: boolean): Promise<LinkedGraphChunk[]> {
    const entityIds = entities.map((e) => e.id);
    if (entityIds.length === 0) return [];

    if (useDb && dbCircuitBreaker.isDbAvailable()) {
      try {
        const mentions = await prisma.graphChunkMention.findMany({
          where: {
            entityId: { in: entityIds },
            chunk: { isEnabled: true, isApproved: true, reviewStatus: 'verified' },
          },
          include: {
            chunk: {
              select: { id: true, collectionType: true, evidenceClass: true, content: true, metadata: true },
            },
          },
          take: 25,
        });

        const byChunk = new Map<string, LinkedGraphChunk>();
        for (const m of mentions) {
          const existing = byChunk.get(m.chunk.id);
          if (existing) {
            if (!existing.linkedEntityIds.includes(m.entityId)) {
              existing.linkedEntityIds.push(m.entityId);
            }
            continue;
          }
          byChunk.set(m.chunk.id, {
            chunkId: m.chunk.id,
            citation: (m.chunk.metadata as any)?.citation || `${m.chunk.collectionType}:${m.chunk.id.slice(0, 8)}`,
            collectionType: m.chunk.collectionType,
            evidenceClass: m.chunk.evidenceClass,
            content: m.chunk.content,
            linkedEntityIds: [m.entityId],
          });
        }
        if (byChunk.size > 0) return Array.from(byChunk.values());
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    // Deterministic in-memory citation resolution for offline / test environments
    const chunks: LinkedGraphChunk[] = [];
    const seenCitations = new Set<string>();
    const codes = new Set(
      entities
        .flatMap((e) => [
          String(e.metadata?.code || '').trim().toUpperCase(),
          String(e.metadata?.rawCode || '').trim().toUpperCase(),
        ])
        .filter(Boolean)
    );
    const names = entities.map((e) => e.canonicalName.toLowerCase());

    const structuredPools: Array<{
      items: Array<{ code?: string; citation: string; content: string; category: string }>;
      collectionType: string;
      evidenceClass: string;
    }> = [
      { items: CONTRAINDICATIONS_CORPUS_CHUNKS, collectionType: 'contraindications_interactions', evidenceClass: 'Class_I_Mandatory_Safety' },
      { items: EMERGENCY_RED_FLAGS_CORPUS_CHUNKS, collectionType: 'emergency_red_flags', evidenceClass: 'Class_I_Mandatory_Safety' },
      { items: DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS, collectionType: 'diagnostic_criteria', evidenceClass: 'Class_I_Clinical_Reference' },
      { items: INVESTIGATIONS_CORPUS_CHUNKS, collectionType: 'medical_investigations', evidenceClass: 'Class_I_Clinical_Reference' },
      { items: CLINICAL_GUIDELINES_CORPUS_CHUNKS, collectionType: 'clinical_guidelines', evidenceClass: 'Class_I_Evidence_Based' },
    ];

    for (const pool of structuredPools) {
      for (const c of pool.items) {
        const citCode = c.citation.match(/\[([A-Z0-9-]+)\]\s*$/i)?.[1]?.toUpperCase();
        const itemCode = c.code?.toUpperCase();
        if (((itemCode && codes.has(itemCode)) || (citCode && codes.has(citCode))) && !seenCitations.has(c.citation)) {
          seenCitations.add(c.citation);
          chunks.push({
            chunkId: `mem-${c.code || citCode}`,
            citation: c.citation,
            collectionType: pool.collectionType,
            evidenceClass: pool.evidenceClass,
            content: c.content,
            linkedEntityIds: entities
              .filter((e) => {
                const ec = String(e.metadata?.code || '').toUpperCase();
                return ec === itemCode || ec === citCode;
              })
              .map((e) => e.id),
          });
        }
      }
    }

    for (const rem of CORE_ELECTROPATHY_REMEDIES) {
      const remCode = rem.code.toUpperCase();
      const remCite = `Class II-A: Electropathy Core [${rem.code}]`;
      if (codes.has(remCode) && !seenCitations.has(remCite)) {
        seenCitations.add(remCite);
        chunks.push({
          chunkId: `mem-remedy-${remCode}`,
          citation: remCite,
          collectionType: 'electropathy_literature',
          evidenceClass: 'Class_II_A_Doctor_Curated',
          content: `Electropathy Remedy ${rem.name} (${rem.code}) [${rem.type}, Polarity: ${rem.polarity}]. Axis: ${rem.organAxis}. Dominant State: ${rem.dominantState}. Role: ${rem.corePhysiologicalRole}.`,
          linkedEntityIds: entities
            .filter((e) => String(e.metadata?.code || '').toUpperCase() === remCode)
            .map((e) => e.id),
        });
      }
    }

    for (const proto of DOCTOR_APPROVED_DATASET) {
      const hasMatch =
        names.some((n) => n === proto.conditionOrTitle.toLowerCase()) ||
        proto.remedies.some((r) => codes.has(r.code.toUpperCase()));
      if (hasMatch && !seenCitations.has(proto.citation)) {
        seenCitations.add(proto.citation);
        chunks.push({
          chunkId: `mem-proto-${proto.conditionOrTitle.slice(0, 16)}`,
          citation: proto.citation,
          collectionType: 'electropathy_literature',
          evidenceClass: 'Class_II_A_Doctor_Curated',
          content: `${proto.conditionOrTitle}: Remedies ${proto.remedies.map((r) => `${r.name} (${r.code})`).join(', ')}. Dilution: ${proto.recommendedDilution}.`,
          linkedEntityIds: [],
        });
      }
    }

    return chunks.slice(0, 10);
  }
}

export const graphTraversalService = new GraphTraversalService();
