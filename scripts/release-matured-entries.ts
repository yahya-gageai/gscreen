import { prisma } from "../src/lib/prisma";
import { releaseMaturedPendingRewards } from "../src/lib/networks/pending-rewards";

try {
  const result = await releaseMaturedPendingRewards();
  console.log(`Released ${result.count} matured wallet entries.`);
} finally {
  await prisma.$disconnect();
}
