/**
 * Phase 0 GraphRAG Domain Types & Interfaces
 */

export type GraphEntityType =
  | 'ORGAN_SYSTEM'
  | 'SYMPTOM'
  | 'PHYSIOLOGICAL_STATE'
  | 'PHYSIOLOGICAL_REQ'
  | 'REMEDY'
  | 'ELECTRICITY'
  | 'BOTANICAL_SPG'
  | 'DISEASE'
  | 'INVESTIGATION'
  | 'GUIDELINE'
  | 'CONTRAINDICATION'
  | 'RED_FLAG'
  | 'MEDICATION_CLASS';

export type GraphRelationType =
  | 'PART_OF'
  | 'PRESENTS_WITH'
  | 'AFFECTS_ORGAN'
  | 'INVOLVES_STATE'
  | 'REQUIRES_ACTION'
  | 'TREATED_BY'
  | 'CONTAINS_SPG'
  | 'WORKUP_WITH'
  | 'CONTRAINDICATED_IN'
  | 'INTERACTS_WITH'
  | 'ESCALATE_ON'
  | 'GOVERNED_BY';

export type GraphReviewStatus = 'verified' | 'pending_review' | 'deprecated';

export interface GraphNodeDTO {
  id: string;
  canonicalName: string;
  normalizedKey: string;
  entityType: GraphEntityType;
  description: string;
  aliases: string[];
  evidenceClass: string;
  reviewStatus: GraphReviewStatus;
  degree: number;
  isHubSuppressed: boolean;
  metadata?: Record<string, any>;
  embedding?: number[];
  embeddingModel?: string;
  graphVersion: number;
}

export interface GraphEdgeDTO {
  id: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationType: GraphRelationType;
  description: string;
  weight: number;
  confidence: number;
  evidenceClass: string;
  reviewStatus: GraphReviewStatus;
  sourceChunkIds: string[];
  sourceDocIds: string[];
  metadata?: Record<string, any>;
  graphVersion: number;
}

export interface GraphPathStep {
  fromId: string;
  fromName: string;
  fromType: GraphEntityType;
  relationType: GraphRelationType;
  toId: string;
  toName: string;
  toType: GraphEntityType;
  weight: number;
  evidenceClass: string;
}

export interface GraphPathDTO {
  hops: number;
  score: number;
  nodes: string[];
  edges: GraphRelationType[];
  evidenceClasses: string[];
  steps: GraphPathStep[];
}

export interface LinkedSeedEntity {
  entity: GraphNodeDTO;
  matchScore: number;
  matchSource: 'exact_code' | 'alias' | 'semantic' | 'hybrid';
}

export interface LinkedGraphChunk {
  chunkId: string;
  citation: string;
  collectionType: string;
  evidenceClass: string;
  content: string;
  linkedEntityIds: string[];
}

export interface LocalTraversalResult {
  query: string;
  expandedQuery: string;
  source: 'postgres' | 'in_memory';
  seedEntities: LinkedSeedEntity[];
  visitedNodes: Array<GraphNodeDTO & { hopDistance: number; relevanceScore: number }>;
  traversedEdges: GraphEdgeDTO[];
  graphPaths: GraphPathDTO[];
  linkedChunks: LinkedGraphChunk[];
  abstained: boolean;
  abstentionReason?: string;
}

export interface CoreGraphSeedSummary {
  graphVersion: number;
  nodesCreatedOrUpdated: number;
  edgesCreatedOrUpdated: number;
  verifiedNodes: number;
  pendingReviewNodes: number;
  chunkMentionsLinked: number;
  embeddedNodes: number;
  persistedToDb: boolean;
}
