import 'dotenv/config';
import { prisma, pgPool } from '../db/prisma.js';
import { coreGraphSeeder } from '../services/graph/coreGraphSeeder.js';
import { graphExtractionService } from '../services/graph/graphExtractionService.js';

async function main() {
  console.log('1) Ensuring Phase 0 Core Graph is seeded...');
  const seedSummary = await coreGraphSeeder.seedCoreGraphToDatabase();
  console.log('   Core Seed:', JSON.stringify(seedSummary));

  console.log('2) Extracting & indexing all verified KnowledgeDocuments into Graph...');
  const verifiedDocs = await prisma.knowledgeDocument.findMany({
    where: { reviewStatus: 'verified', status: 'approved' },
    select: { id: true, fileName: true, collectionType: true },
  });

  for (const doc of verifiedDocs) {
    const res = await graphExtractionService.indexDocumentToGraph(doc.id);
    console.log(
      `   [${doc.collectionType}] ${doc.fileName}: chunks=${res.chunksProcessed}, cacheHits=${res.cacheHits}, created=${res.entitiesCreated}, merged=${res.entitiesMerged}, rels=${res.relationsUpserted}, claims=${res.claimsCreated}`
    );
  }

  await pgPool.end();
}

main().catch(async (err) => {
  console.error('Graph corpus indexing failed:', err);
  await pgPool.end().catch(() => {});
  process.exit(1);
});
