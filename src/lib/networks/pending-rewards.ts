import { DebtRepaymentStatus, LedgerStatus, LedgerType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function releaseMaturedPendingRewards(now = new Date()) {
  return prisma.$transaction(async (tx) => {
    const eligible = await tx.walletEntry.findMany({
      where: {
        status: LedgerStatus.PENDING,
        type: { in: [LedgerType.EARNING, LedgerType.REFERRAL_EARNING] },
        releaseAt: { lte: now },
        user: { is: { suspendedAt: null } },
      },
      select: { id: true, userId: true },
    });
    const userIds = [...new Set(eligible.map((entry) => entry.userId))].sort();
    for (const userId of userIds) {
      await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    }

    const entries = await tx.walletEntry.findMany({
      where: {
        id: { in: eligible.map((entry) => entry.id) },
        status: LedgerStatus.PENDING,
        releaseAt: { lte: now },
        user: { is: { suspendedAt: null } },
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });

    for (const entry of entries) {
      let remainingCoins = Math.max(0, entry.amountCoins);
      const debts = await tx.walletDebt.findMany({
        where: { userId: entry.userId, outstandingCoins: { gt: 0 } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });

      for (const debt of debts) {
        if (remainingCoins === 0) break;
        const repaymentCoins = Math.min(remainingCoins, debt.outstandingCoins);
        const updatedDebt = await tx.walletDebt.updateMany({
          where: { id: debt.id, outstandingCoins: { gte: repaymentCoins } },
          data: { outstandingCoins: { decrement: repaymentCoins } },
        });
        if (updatedDebt.count !== 1) {
          throw new Error("Wallet debt changed during repayment.");
        }

        const ledgerEntry = await tx.walletEntry.create({
          data: {
            userId: entry.userId,
            type: LedgerType.DEBT_REPAYMENT,
            status: LedgerStatus.AVAILABLE,
            amountCoins: -repaymentCoins,
            reference: `debt-payment:${entry.id}:${debt.id}`,
            description: "Outstanding reward debt repayment",
          },
        });
        await tx.debtRepayment.create({
          data: {
            debtId: debt.id,
            sourceEntryId: entry.id,
            ledgerEntryId: ledgerEntry.id,
            amountCoins: repaymentCoins,
            status: DebtRepaymentStatus.APPLIED,
          },
        });
        remainingCoins -= repaymentCoins;
      }

      await tx.walletEntry.update({
        where: { id: entry.id },
        data: { status: LedgerStatus.AVAILABLE },
      });
    }
    return { count: entries.length };
  });
}
