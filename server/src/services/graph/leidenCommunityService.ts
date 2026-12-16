import crypto from 'crypto';
import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { coreGraphSeeder } from './coreGraphSeeder.js';
import { InMemoryGraphWorkspace } from './graphBuilderService.js';
import { GraphEdgeDTO, GraphNodeDTO } from './types.js';

export interface HierarchicalCommunityDTO {
  id: string;
  communityKey: string;
  level: 0 | 1 | 2;
  parentCommunityId: string | null;
  memberEntityIds: string[];
  size: number;
  evidenceScope: 'Class_I' | 'Class_II_A' | 'mixed_verified';
  isDirty: boolean;
  graphVersion: number;
}

export interface LeidenClusteringOptions {
  graphVersion?: number;
  l0Resolution?: number;
  l1Resolution?: number;
  l2Resolution?: number;
  l1MaxSize?: number;
  l2MaxSize?: number;
  persistToDb?: boolean;
  workspace?: InMemoryGraphWorkspace;
}

export interface LeidenClusteringResult {
  graphVersion: number;
  totalVerifiedEntities: number;
  totalVerifiedRelations: number;
  communities: HierarchicalCommunityDTO[];
  countsByLevel: { L0: number; L1: number; L2: number };
  persistedToDb: boolean;
}

function stableCommunityUuid(key: string): string {
  const hex = crypto.createHash('sha1').update(key).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-c${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Pure TypeScript Weighted Modularity + Leiden Refinement Community Detection Service.
 * Builds a strictly nested L0 (coarse) -> L1 (mid) -> L2 (fine) hierarchy over verified entities.
 */
export class LeidenCommunityService {
  /**
   * Executes hierarchical Leiden clustering over either an InMemoryGraphWorkspace,
   * PostgreSQL verified graph, or the deterministic core graph snapshot.
   */
  async buildHierarchicalCommunities(options?: LeidenClusteringOptions): Promise<LeidenClusteringResult> {
    const graphVersion = options?.graphVersion ?? 1;
    const l0Res = options?.l0Resolution ?? 0.65;
    const l1Res = options?.l1Resolution ?? 1.15;
    const l2Res = options?.l2Resolution ?? 1.75;
    const l1MaxSize = options?.l1MaxSize ?? 35;
    const l2MaxSize = options?.l2MaxSize ?? 14;

    const { nodes, edges, useDb } = await this.loadVerifiedSubgraph(options);

    const verifiedNodes = nodes.filter(
      (n) =>
        n.reviewStatus === 'verified' &&
        !n.isHubSuppressed &&
        !n.evidenceClass.includes('Class_II_B')
    );
    const verifiedIds = new Set(verifiedNodes.map((n) => n.id));
    const verifiedEdges = edges.filter(
      (e) =>
        e.reviewStatus === 'verified' &&
        !e.evidenceClass.includes('Class_II_B') &&
        verifiedIds.has(e.sourceEntityId) &&
        verifiedIds.has(e.targetEntityId) &&
        e.sourceEntityId !== e.targetEntityId
    );

    const nodeById = new Map(verifiedNodes.map((n) => [n.id, n]));
    const communities: HierarchicalCommunityDTO[] = [];

    // Level 0: Coarse domains
    const l0Clusters = this.clusterSubgraph(
      verifiedNodes.map((n) => n.id),
      verifiedEdges,
      l0Res,
      Math.max(45, l1MaxSize * 2)
    );

    l0Clusters.forEach((l0Members, idx0) => {
      const l0Key = `v${graphVersion}-L0-${idx0 + 1}`;
      const l0Id = stableCommunityUuid(l0Key);
      communities.push({
        id: l0Id,
        communityKey: l0Key,
        level: 0,
        parentCommunityId: null,
        memberEntityIds: l0Members,
        size: l0Members.length,
        evidenceScope: this.computeEvidenceScope(l0Members, nodeById),
        isDirty: false,
        graphVersion,
      });

      // Level 1: Mid-level therapeutic & diagnostic clusters nested inside L0
      const l1Clusters =
        l0Members.length <= 12
          ? [l0Members]
          : this.clusterSubgraph(l0Members, verifiedEdges, l1Res, l1MaxSize);

      l1Clusters.forEach((l1Members, idx1) => {
        const l1Key = `${l0Key}-L1-${idx1 + 1}`;
        const l1Id = stableCommunityUuid(l1Key);
        communities.push({
          id: l1Id,
          communityKey: l1Key,
          level: 1,
          parentCommunityId: l0Id,
          memberEntityIds: l1Members,
          size: l1Members.length,
          evidenceScope: this.computeEvidenceScope(l1Members, nodeById),
          isDirty: false,
          graphVersion,
        });

        // Level 2: Fine-grained condition/remedy leaf clusters nested inside L1
        const l2Clusters =
          l1Members.length <= 10
            ? [l1Members]
            : this.clusterSubgraph(l1Members, verifiedEdges, l2Res, l2MaxSize);

        l2Clusters.forEach((l2Members, idx2) => {
          const l2Key = `${l1Key}-L2-${idx2 + 1}`;
          const l2Id = stableCommunityUuid(l2Key);
          communities.push({
            id: l2Id,
            communityKey: l2Key,
            level: 2,
            parentCommunityId: l1Id,
            memberEntityIds: l2Members,
            size: l2Members.length,
            evidenceScope: this.computeEvidenceScope(l2Members, nodeById),
            isDirty: false,
            graphVersion,
          });
        });
      });
    });

    let persistedToDb = false;
    if (useDb) {
      await this.persistCommunitiesToDb(communities, graphVersion);
      persistedToDb = true;
    }

    return {
      graphVersion,
      totalVerifiedEntities: verifiedNodes.length,
      totalVerifiedRelations: verifiedEdges.length,
      communities,
      countsByLevel: {
        L0: communities.filter((c) => c.level === 0).length,
        L1: communities.filter((c) => c.level === 1).length,
        L2: communities.filter((c) => c.level === 2).length,
      },
      persistedToDb,
    };
  }

  /**
   * Weighted Modularity Local Moving + Leiden Connected-Component Refinement + Size-Bounded Splitting.
   */
  private clusterSubgraph(
    memberIds: string[],
    allEdges: GraphEdgeDTO[],
    resolution: number,
    maxClusterSize: number
  ): string[][] {
    if (memberIds.length === 0) return [];
    if (memberIds.length <= 3) return [memberIds];

    const memberSet = new Set(memberIds);
    const adj = new Map<string, Array<{ to: string; weight: number }>>();
    const degree = new Map<string, number>();

    for (const id of memberIds) {
      adj.set(id, []);
      degree.set(id, 0);
    }

    let totalWeight2m = 0;
    for (const e of allEdges) {
      if (!memberSet.has(e.sourceEntityId) || !memberSet.has(e.targetEntityId)) continue;
      const w = Math.max(0.1, e.weight);
      adj.get(e.sourceEntityId)!.push({ to: e.targetEntityId, weight: w });
      adj.get(e.targetEntityId)!.push({ to: e.sourceEntityId, weight: w });
      degree.set(e.sourceEntityId, (degree.get(e.sourceEntityId) || 0) + w);
      degree.set(e.targetEntityId, (degree.get(e.targetEntityId) || 0) + w);
      totalWeight2m += 2 * w;
    }

    // Disconnected subgraph with zero edges: split evenly by maxClusterSize
    if (totalWeight2m === 0) {
      return this.chunkArray(memberIds, maxClusterSize);
    }

    // Step 1: Local Moving Phase (weighted modularity optimization)
    const commOf = new Map<string, string>();
    const commTotalDeg = new Map<string, number>();
    const commSize = new Map<string, number>();

    for (const id of memberIds) {
      commOf.set(id, id);
      commTotalDeg.set(id, degree.get(id) || 0);
      commSize.set(id, 1);
    }

    const orderedIds = [...memberIds].sort();
    for (let pass = 0; pass < 12; pass++) {
      let movedAny = false;
      for (const u of orderedIds) {
        const curComm = commOf.get(u)!;
        const kU = degree.get(u) || 0;
        if (kU === 0) continue;

        const neighborWeights = new Map<string, number>();
        for (const edge of adj.get(u) || []) {
          const targetComm = commOf.get(edge.to)!;
          neighborWeights.set(targetComm, (neighborWeights.get(targetComm) || 0) + edge.weight);
        }

        const kUInCur = neighborWeights.get(curComm) || 0;
        const curTot = (commTotalDeg.get(curComm) || 0) - kU;

        let bestComm = curComm;
        let bestGain = 0;

        for (const [candComm, kUInCand] of neighborWeights.entries()) {
          if (candComm === curComm) continue;
          if ((commSize.get(candComm) || 0) >= maxClusterSize) continue;

          const candTot = commTotalDeg.get(candComm) || 0;
          const gain =
            (kUInCand - kUInCur) -
            resolution * kU * ((candTot - curTot) / totalWeight2m);

          if (gain > bestGain + 1e-9) {
            bestGain = gain;
            bestComm = candComm;
          }
        }

        if (bestComm !== curComm) {
          commOf.set(u, bestComm);
          commTotalDeg.set(curComm, curTot);
          commTotalDeg.set(bestComm, (commTotalDeg.get(bestComm) || 0) + kU);
          commSize.set(curComm, (commSize.get(curComm) || 1) - 1);
          commSize.set(bestComm, (commSize.get(bestComm) || 0) + 1);
          movedAny = true;
        }
      }
      if (!movedAny) break;
    }

    // Group preliminary communities
    const grouped = new Map<string, string[]>();
    for (const id of orderedIds) {
      const c = commOf.get(id)!;
      const list = grouped.get(c) || [];
      list.push(id);
      grouped.set(c, list);
    }

    // Step 2: Leiden Refinement Phase — split internally disconnected clusters & enforce maxClusterSize
    const refined: string[][] = [];
    for (const rawCluster of grouped.values()) {
      const components = this.extractConnectedComponents(rawCluster, adj);
      for (const comp of components) {
        if (comp.length <= maxClusterSize) {
          refined.push(comp);
        } else {
          // Recursive higher-resolution split or deterministic chunking if densely connected
          const sub = this.splitOversizedComponent(comp, allEdges, resolution * 1.6, maxClusterSize);
          refined.push(...sub);
        }
      }
    }

    // Merge tiny isolated singletons into best connected neighbor community when possible
    return this.consolidateTinyClusters(refined, adj, maxClusterSize);
  }

  private extractConnectedComponents(
    clusterNodes: string[],
    adj: Map<string, Array<{ to: string; weight: number }>>
  ): string[][] {
    const allowed = new Set(clusterNodes);
    const visited = new Set<string>();
    const components: string[][] = [];

    for (const start of clusterNodes) {
      if (visited.has(start)) continue;
      const comp: string[] = [];
      const queue = [start];
      visited.add(start);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        comp.push(cur);
        for (const edge of adj.get(cur) || []) {
          if (allowed.has(edge.to) && !visited.has(edge.to)) {
            visited.add(edge.to);
            queue.push(edge.to);
          }
        }
      }
      components.push(comp);
    }
    return components;
  }

  private splitOversizedComponent(
    comp: string[],
    allEdges: GraphEdgeDTO[],
    higherRes: number,
    maxClusterSize: number
  ): string[][] {
    if (comp.length <= maxClusterSize) return [comp];
    if (higherRes > 6.0) {
      return this.chunkArray(comp, maxClusterSize);
    }
    const sub = this.clusterSubgraph(comp, allEdges, higherRes, maxClusterSize);
    if (sub.length <= 1) {
      return this.chunkArray(comp, maxClusterSize);
    }
    return sub;
  }

  private consolidateTinyClusters(
    clusters: string[][],
    adj: Map<string, Array<{ to: string; weight: number }>>,
    maxClusterSize: number
  ): string[][] {
    if (clusters.length <= 1) return clusters;

    const clusterIdxOf = new Map<string, number>();
    clusters.forEach((c, idx) => c.forEach((id) => clusterIdxOf.set(id, idx)));

    const active = clusters.map((c) => [...c]);
    for (let i = 0; i < active.length; i++) {
      const cur = active[i]!;
      if (cur.length === 0 || cur.length >= 2) continue;
      const soloId = cur[0]!;
      let bestTargetIdx = -1;
      let bestWeight = 0;
      for (const edge of adj.get(soloId) || []) {
        const tIdx = clusterIdxOf.get(edge.to);
        if (tIdx !== undefined && tIdx !== i && active[tIdx]!.length > 0 && active[tIdx]!.length < maxClusterSize) {
          if (edge.weight > bestWeight) {
            bestWeight = edge.weight;
            bestTargetIdx = tIdx;
          }
        }
      }
      if (bestTargetIdx >= 0) {
        active[bestTargetIdx]!.push(soloId);
        clusterIdxOf.set(soloId, bestTargetIdx);
        active[i] = [];
      }
    }

    return active.filter((c) => c.length > 0).sort((a, b) => b.length - a.length);
  }

  private chunkArray<T>(arr: T[], size: number): T[][] {
    const out: T[][] = [];
    for (let i = 0; i < arr.length; i += size) {
      out.push(arr.slice(i, i + size));
    }
    return out;
  }

  private computeEvidenceScope(
    memberIds: string[],
    nodeById: Map<string, GraphNodeDTO>
  ): 'Class_I' | 'Class_II_A' | 'mixed_verified' {
    let hasClassI = false;
    let hasClassIIA = false;
    for (const id of memberIds) {
      const ev = nodeById.get(id)?.evidenceClass || '';
      if (ev.startsWith('Class_I_')) hasClassI = true;
      else if (ev.startsWith('Class_II_A')) hasClassIIA = true;
    }
    if (hasClassI && !hasClassIIA) return 'Class_I';
    if (hasClassIIA && !hasClassI) return 'Class_II_A';
    return 'mixed_verified';
  }

  private async loadVerifiedSubgraph(options?: LeidenClusteringOptions): Promise<{
    nodes: GraphNodeDTO[];
    edges: GraphEdgeDTO[];
    useDb: boolean;
  }> {
    if (options?.workspace) {
      return {
        nodes: options.workspace.nodes,
        edges: options.workspace.edges,
        useDb: false,
      };
    }

    if (options?.persistToDb !== false && dbCircuitBreaker.isDbAvailable()) {
      try {
        const [dbNodes, dbEdges] = await Promise.all([
          prisma.graphEntity.findMany({ where: { reviewStatus: 'verified' } }),
          prisma.graphRelation.findMany({ where: { reviewStatus: 'verified' } }),
        ]);
        if (dbNodes.length > 0) {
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
            useDb: true,
          };
        }
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    const snap = coreGraphSeeder.getCachedSnapshot(options?.graphVersion ?? 1);
    return {
      nodes: snap.nodes,
      edges: snap.edges,
      useDb: false,
    };
  }

  private async persistCommunitiesToDb(
    communities: HierarchicalCommunityDTO[],
    graphVersion: number
  ): Promise<void> {
    await prisma.graphCommunity.deleteMany({ where: { graphVersion } });
    for (const c of communities) {
      await prisma.graphCommunity.create({
        data: {
          id: c.id,
          communityKey: c.communityKey,
          level: c.level,
          parentCommunityId: c.parentCommunityId,
          size: c.size,
          evidenceScope: c.evidenceScope,
          isDirty: false,
          graphVersion: c.graphVersion,
        },
      });
      if (c.memberEntityIds.length > 0) {
        await prisma.graphCommunityMember.createMany({
          data: c.memberEntityIds.map((entityId) => ({
            communityId: c.id,
            entityId,
          })),
          skipDuplicates: true,
        });
      }
    }
  }
}

export const leidenCommunityService = new LeidenCommunityService();
