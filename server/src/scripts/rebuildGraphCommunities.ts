import 'dotenv/config';
import { pgPool } from '../db/prisma.js';
import { communitySummaryService } from '../services/graph/communitySummaryService.js';

async function main() {
  console.log('Running Hierarchical Leiden Clustering & Bottom-Up Community Summarization...');
  const result = await communitySummaryService.rebuildCommunitiesAndReports({
    graphVersion: 1,
    persistToDb: true,
  });
  console.log(
    'Community Rebuild Summary:',
    JSON.stringify(
      {
        graphVersion: result.graphVersion,
        communitiesTotal: result.communitiesTotal,
        reportsGenerated: result.reportsGenerated,
        countsByLevel: result.countsByLevel,
        tokensUsed: result.tokensUsed,
        persistedToDb: result.persistedToDb,
      },
      null,
      2
    )
  );
  await pgPool.end();
}

main().catch(async (err) => {
  console.error('Community rebuild failed:', err);
  await pgPool.end().catch(() => {});
  process.exit(1);
});
