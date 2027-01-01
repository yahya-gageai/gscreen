import { prisma } from "../src/lib/prisma";
import { releaseMaturedPendingRewards } from "../src/lib/networks/pending-rewards";

async function main() {
  try {
    const result = await releaseMaturedPendingRewards();
    console.log(`Released ${result.count} matured wallet entries.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
