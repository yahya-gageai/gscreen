import {
  AdminAuditAction,
  DebtRepaymentStatus,
  LedgerStatus,
  LedgerType,
  Prisma,
  ProviderTransactionStatus,
  WithdrawalStatus,
  type NetworkProvider,
  type PayoutMethod,
} from "@prisma/client";
import { MINIMUM_WITHDRAWAL_COINS } from "@/lib/reward-policy";
import { prisma } from "@/lib/prisma";
import { withdrawalsEnabled } from "./config";
import { assessWithdrawalRisk } from "./fraud-checks";

export class WithdrawalRuleError extends Error {}
export class WithdrawalsDisabledError extends Error {}
export class WithdrawalNotFoundError extends Error {}
export class WithdrawalAlreadyReviewedError extends Error {}

type CreateWithdrawalInput = {
  amountCoins: number;
  method: PayoutMethod;
  payoutDetails: string;
};

type ReviewWithdrawalInput =
  | { decision: "approve"; paymentReference: string; note?: string }
  | { decision: "reject"; reason: string };

async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
}

export async function createWithdrawalRequest(
  userId: string,
  input: CreateWithdrawalInput,
  now = new Date(),
) {
  if (!withdrawalsEnabled()) throw new WithdrawalsDisabledError("Withdrawals are currently disabled.");
  if (!Number.isSafeInteger(input.amountCoins) || input.amountCoins < MINIMUM_WITHDRAWAL_COINS) {
    throw new WithdrawalRuleError(`Minimum withdrawal is ${MINIMUM_WITHDRAWAL_COINS} coins ($3).`);
  }
  const payoutDetails = input.payoutDetails.trim();
  if (payoutDetails.length < 4 || payoutDetails.length > 200) {
    throw new WithdrawalRuleError("Enter payout details between 4 and 200 characters.");
  }

  return prisma.$transaction(async (tx) => {
    await lockUser(tx, userId);
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, createdAt: true, suspendedAt: true },
    });
    if (!user) throw new WithdrawalNotFoundError("Account not found.");
    if (user.suspendedAt) throw new WithdrawalRuleError("Suspended users cannot withdraw.");

    const debt = await tx.walletDebt.aggregate({
      where: { userId, outstandingCoins: { gt: 0 } },
      _sum: { outstandingCoins: true },
    });
    if ((debt._sum.outstandingCoins ?? 0) > 0) {
      throw new WithdrawalRuleError("Withdrawals are unavailable while your account has outstanding reward debt.");
    }

    const balance = await tx.walletEntry.aggregate({
      where: { userId, status: LedgerStatus.AVAILABLE },
      _sum: { amountCoins: true },
    });
    if ((balance._sum.amountCoins ?? 0) < input.amountCoins) {
      throw new WithdrawalRuleError("You do not have enough available coins for this withdrawal.");
    }

    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [requestsInLastDay, recentReversalCount] = await Promise.all([
      tx.withdrawal.count({ where: { userId, requestedAt: { gte: dayAgo } } }),
      tx.providerTransaction.count({
        where: {
          status: ProviderTransactionStatus.REVERSED,
          reversedAt: { gte: monthAgo },
          OR: [{ userId }, { referrerId: userId }],
        },
      }),
    ]);
    const riskFlags = assessWithdrawalRisk({
      accountCreatedAt: user.createdAt,
      recentReversalCount,
      requestsInLastDay,
    }, now);

    const withdrawal = await tx.withdrawal.create({
      data: {
        userId,
        amountCoins: input.amountCoins,
        method: input.method,
        payoutDetails,
        riskFlags,
      },
    });
    await tx.walletEntry.create({
      data: {
        userId,
        withdrawalId: withdrawal.id,
        type: LedgerType.WITHDRAWAL,
        status: LedgerStatus.AVAILABLE,
        amountCoins: -input.amountCoins,
        reference: `withdrawal:${withdrawal.id}:hold`,
        description: "Withdrawal hold",
      },
    });
    return withdrawal;
  });
}

export async function reviewWithdrawal(
  adminId: string,
  withdrawalId: string,
  input: ReviewWithdrawalInput,
  now = new Date(),
) {
  if (!withdrawalsEnabled()) throw new WithdrawalsDisabledError("Withdrawals are currently disabled.");
  return prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "Withdrawal" WHERE "id" = ${withdrawalId} FOR UPDATE
    `;
    if (locked.length === 0) throw new WithdrawalNotFoundError("Withdrawal request not found.");

    const withdrawal = await tx.withdrawal.findUnique({ where: { id: withdrawalId } });
    if (!withdrawal) throw new WithdrawalNotFoundError("Withdrawal request not found.");
    if (withdrawal.status !== WithdrawalStatus.PENDING) {
      throw new WithdrawalAlreadyReviewedError("This withdrawal has already been reviewed.");
    }

    if (input.decision === "approve") {
      await lockUser(tx, withdrawal.userId);
      const user = await tx.user.findUnique({
        where: { id: withdrawal.userId },
        select: { suspendedAt: true },
      });
      if (user?.suspendedAt) throw new WithdrawalRuleError("Suspended users cannot withdraw.");
      const paymentReference = input.paymentReference.trim();
      if (paymentReference.length < 1 || paymentReference.length > 150) {
        throw new WithdrawalRuleError("Enter a payment reference between 1 and 150 characters.");
      }
      const updated = await tx.withdrawal.update({
        where: { id: withdrawal.id },
        data: {
          status: WithdrawalStatus.PAID,
          paymentReference,
          reviewNote: input.note?.trim() || null,
          reviewedById: adminId,
          reviewedAt: now,
        },
      });
      await tx.adminAuditLog.create({
        data: {
          adminId,
          action: AdminAuditAction.WITHDRAWAL_APPROVED,
          targetId: withdrawal.id,
          details: {
            amountCoins: withdrawal.amountCoins,
            paymentReference,
            note: input.note?.trim() || null,
          },
        },
      });
      return updated;
    }

    const reason = input.reason.trim();
    if (reason.length < 3 || reason.length > 500) {
      throw new WithdrawalRuleError("Enter a rejection reason between 3 and 500 characters.");
    }
    await lockUser(tx, withdrawal.userId);
    const updated = await tx.withdrawal.update({
      where: { id: withdrawal.id },
      data: {
        status: WithdrawalStatus.REJECTED,
        reviewNote: reason,
        reviewedById: adminId,
        reviewedAt: now,
      },
    });
    await tx.walletEntry.create({
      data: {
        userId: withdrawal.userId,
        withdrawalId: withdrawal.id,
        type: LedgerType.WITHDRAWAL_REFUND,
        status: LedgerStatus.AVAILABLE,
        amountCoins: withdrawal.amountCoins,
        reference: `withdrawal:${withdrawal.id}:refund`,
        description: "Rejected withdrawal returned",
      },
    });
    await tx.adminAuditLog.create({
      data: {
        adminId,
        action: AdminAuditAction.WITHDRAWAL_REJECTED,
        targetId: withdrawal.id,
        details: { amountCoins: withdrawal.amountCoins, reason },
      },
    });
    return updated;
  });
}

export async function recordReversalDebt(
  tx: Prisma.TransactionClient,
  input: {
    userId: string;
    providerTransactionId: string;
    provider: NetworkProvider;
    externalTransactionId: string;
    recipient: "user" | "referrer";
    amountCoins: number;
  },
) {
  if (input.amountCoins <= 0) return null;
  return tx.walletDebt.create({
    data: {
      userId: input.userId,
      providerTransactionId: input.providerTransactionId,
      reference: `network:${input.provider}:${input.externalTransactionId}:debt-${input.recipient}`,
      amountCoins: input.amountCoins,
      outstandingCoins: input.amountCoins,
    },
  });
}

export async function restoreDebtRepayments(
  tx: Prisma.TransactionClient,
  sourceEntryId: string,
  now = new Date(),
): Promise<void> {
  const repayments = await tx.debtRepayment.findMany({
    where: { sourceEntryId, status: DebtRepaymentStatus.APPLIED },
  });
  for (const repayment of repayments) {
    await tx.walletDebt.update({
      where: { id: repayment.debtId },
      data: { outstandingCoins: { increment: repayment.amountCoins } },
    });
    await tx.walletEntry.update({
      where: { id: repayment.ledgerEntryId },
      data: { status: LedgerStatus.REVERSED },
    });
    await tx.debtRepayment.update({
      where: { id: repayment.id },
      data: { status: DebtRepaymentStatus.REVERSED, reversedAt: now },
    });
  }
}
