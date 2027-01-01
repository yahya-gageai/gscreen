import { LedgerStatus, LedgerType } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export function releaseMaturedPendingRewards(now = new Date()) {
  return prisma.walletEntry.updateMany({
    where: {
      status: LedgerStatus.PENDING,
      type: { in: [LedgerType.EARNING, LedgerType.REFERRAL_EARNING] },
      releaseAt: { lte: now },
    },
    data: { status: LedgerStatus.AVAILABLE },
  });
}
