import 'dotenv/config';
import { pgPool } from '../db/prisma.js';
import { coreGraphSeeder } from '../services/graph/coreGraphSeeder.js';

async function main() {
  console.log('Seeding Phase 0 ElectropathyAI Core Knowledge Graph...');
  const summary = await coreGraphSeeder.seedCoreGraphToDatabase();
  console.log('Graph Seed Summary:', JSON.stringify(summary, null, 2));
  await pgPool.end();
}

main().catch(async (err) => {
  console.error('Core graph seed failed:', err);
  await pgPool.end().catch(() => {});
  process.exit(1);
});
