import { randomUUID } from "node:crypto";
import {
  LedgerStatus,
  LedgerType,
  NetworkProvider,
  PayoutMethod,
  ProviderTransactionStatus,
  UserRole,
} from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { releaseMaturedPendingRewards } from "@/lib/networks/pending-rewards";
import { processMockPostback } from "@/lib/networks/postback-service";
import { createWithdrawalRequest, reviewWithdrawal, WithdrawalRuleError } from "./service";

let userIds: string[] = [];
let transactionIds: string[] = [];
let userId = "";
let adminId = "";

function nextId(prefix: string) {
  return `${prefix}-${randomUUID()}`;
}

async function createUser(role: UserRole = UserRole.USER) {
  const suffix = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: `withdrawal-${suffix}@example.test`,
      passwordHash: "test-only",
      referralCode: `withdrawal-${suffix}`,
      role,
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user.id;
}

async function addAvailableCoins(ownerId: string, amountCoins: number) {
  await prisma.walletEntry.create({
    data: {
      userId: ownerId,
      type: LedgerType.ADMIN_ADJUSTMENT,
      status: LedgerStatus.AVAILABLE,
      amountCoins,
      reference: nextId("seed"),
      description: "Test wallet funding",
    },
  });
}

async function getAvailableCoins(ownerId: string) {
  const aggregate = await prisma.walletEntry.aggregate({
    where: { userId: ownerId, status: LedgerStatus.AVAILABLE },
    _sum: { amountCoins: true },
  });
  return aggregate._sum.amountCoins ?? 0;
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  userIds = [];
  transactionIds = [];
  userId = await createUser();
  adminId = await createUser(UserRole.ADMIN);
});

afterEach(async () => {
  await prisma.postbackReceipt.deleteMany({
    where: { provider: NetworkProvider.CPX, externalTransactionId: { in: transactionIds } },
  });
  await prisma.debtRepayment.deleteMany({
    where: { debt: { userId: { in: userIds } } },
  });
  await prisma.adminAuditLog.deleteMany({
    where: { adminId: { in: userIds } },
  });
  await prisma.walletEntry.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.withdrawal.deleteMany({
    where: { OR: [{ userId: { in: userIds } }, { reviewedById: { in: userIds } }] },
  });
  await prisma.walletDebt.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.providerTransaction.deleteMany({
    where: { provider: NetworkProvider.CPX, externalTransactionId: { in: transactionIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("withdrawal rules", () => {
  it("requires the $3 minimum and counts only available coins", async () => {
    await addAvailableCoins(userId, 2_999);
    await prisma.walletEntry.create({
      data: {
        userId,
        type: LedgerType.EARNING,
        status: LedgerStatus.PENDING,
        amountCoins: 20_000,
        reference: nextId("pending"),
        description: "Pending reward",
      },
    });

    await expect(createWithdrawalRequest(userId, {
      amountCoins: 2_999,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "test-account",
    })).rejects.toBeInstanceOf(WithdrawalRuleError);
    await expect(createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "test-account",
    })).rejects.toThrow("not have enough available coins");
  });

  it("blocks suspended users from requesting withdrawals without changing balances", async () => {
    await addAvailableCoins(userId, 5_000);
    await prisma.user.update({ where: { id: userId }, data: { suspendedAt: new Date() } });

    await expect(createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "test-account",
    })).rejects.toThrow("Suspended users cannot withdraw");

    expect(await getAvailableCoins(userId)).toBe(5_000);
    expect(await prisma.withdrawal.count({ where: { userId } })).toBe(0);
  });

  it("holds available coins and returns them after a rejection with an audit record", async () => {
    await addAvailableCoins(userId, 5_000);
    const withdrawal = await createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.EASYPAISA,
      payoutDetails: "wallet-1234",
    });
    expect(await getAvailableCoins(userId)).toBe(2_000);

    const reviewed = await reviewWithdrawal(adminId, withdrawal.id, {
      decision: "reject",
      reason: "Payout details could not be verified",
    });
    expect(reviewed.status).toBe("REJECTED");
    expect(await getAvailableCoins(userId)).toBe(5_000);
    await expect(reviewWithdrawal(adminId, withdrawal.id, {
      decision: "reject",
      reason: "Second review",
    })).rejects.toThrow("already been reviewed");
    expect(await prisma.adminAuditLog.count({
      where: { adminId, targetId: withdrawal.id, action: "WITHDRAWAL_REJECTED" },
    })).toBe(1);
  });

  it("records payment reference and audit entry when approved", async () => {
    await addAvailableCoins(userId, 4_000);
    const withdrawal = await createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.BANK,
      payoutDetails: "bank-account-1234",
    });

    const reviewed = await reviewWithdrawal(adminId, withdrawal.id, {
      decision: "approve",
      paymentReference: "payment-transaction-123",
    });
    expect(reviewed).toMatchObject({ status: "PAID", paymentReference: "payment-transaction-123" });
    expect(await getAvailableCoins(userId)).toBe(1_000);
    expect(await prisma.adminAuditLog.count({
      where: { adminId, targetId: withdrawal.id, action: "WITHDRAWAL_APPROVED" },
    })).toBe(1);
  });

  it("does not approve a pending withdrawal after the user is suspended", async () => {
    await addAvailableCoins(userId, 4_000);
    const withdrawal = await createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.BANK,
      payoutDetails: "bank-account-1234",
    });
    await prisma.user.update({ where: { id: userId }, data: { suspendedAt: new Date() } });

    await expect(reviewWithdrawal(adminId, withdrawal.id, {
      decision: "approve",
      paymentReference: "payment-transaction-123",
    })).rejects.toThrow("Suspended users cannot withdraw");

    expect(await prisma.withdrawal.findUniqueOrThrow({ where: { id: withdrawal.id } })).toMatchObject({ status: "PENDING" });
    expect(await getAvailableCoins(userId)).toBe(1_000);
  });

  it("prevents concurrent requests from spending the same available coins", async () => {
    await addAvailableCoins(userId, 5_000);
    const request = () => createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "wallet-1234",
    });

    const results = await Promise.allSettled([request(), request()]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await getAvailableCoins(userId)).toBe(2_000);
    expect(await prisma.withdrawal.count({ where: { userId, status: "PENDING" } })).toBe(1);
  });

  it("flags new accounts, recent reversals, and repeated withdrawal attempts for review", async () => {
    const transactionId = nextId("risk-conversion");
    transactionIds.push(transactionId);
    await prisma.user.update({
      where: { id: userId },
      data: { createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) },
    });
    await prisma.providerTransaction.create({
      data: {
        provider: NetworkProvider.CPX,
        externalTransactionId: transactionId,
        userId,
        netRevenueCents: 100,
        userCoins: 700,
        referrerCoins: 0,
        platformCoinsEquivalent: 300,
        status: ProviderTransactionStatus.REVERSED,
        reversedAt: new Date(),
      },
    });
    await prisma.withdrawal.createMany({
      data: Array.from({ length: 3 }, () => ({
        userId,
        amountCoins: 3_000,
        method: PayoutMethod.JAZZCASH,
        payoutDetails: "test-account",
        status: "REJECTED" as const,
      })),
    });
    await addAvailableCoins(userId, 4_000);

    const withdrawal = await createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "wallet-1234",
    });
    expect(withdrawal.riskFlags).toEqual(expect.arrayContaining([
      "new_account",
      "recent_reversals",
      "high_request_velocity",
    ]));
  });

  it("records post-payout reversal debt and deducts it from future matured earnings", async () => {
    const transactionId = nextId("paid-conversion");
    transactionIds.push(transactionId);
    const transaction = await prisma.providerTransaction.create({
      data: {
        provider: NetworkProvider.CPX,
        externalTransactionId: transactionId,
        userId,
        netRevenueCents: 1_000,
        userCoins: 7_000,
        referrerCoins: 0,
        platformCoinsEquivalent: 3_000,
      },
    });
    await prisma.walletEntry.create({
      data: {
        userId,
        providerTransactionId: transaction.id,
        type: LedgerType.EARNING,
        status: LedgerStatus.AVAILABLE,
        amountCoins: 5_000,
        reference: `network:CPX:${transactionId}:user`,
        description: "Reward",
      },
    });
    const withdrawal = await createWithdrawalRequest(userId, {
      amountCoins: 5_000,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "wallet-1234",
    });
    await reviewWithdrawal(adminId, withdrawal.id, {
      decision: "approve",
      paymentReference: "paid-out-reference",
    });
    expect(await getAvailableCoins(userId)).toBe(0);

    expect(await processMockPostback(NetworkProvider.CPX, {
      eventId: nextId("reversal-event"),
      transactionId,
      action: "reversal",
    })).toEqual({ status: "reversed" });
    expect(await prisma.walletDebt.aggregate({
      where: { userId },
      _sum: { outstandingCoins: true },
    })).toMatchObject({ _sum: { outstandingCoins: 5_000 } });
    await expect(createWithdrawalRequest(userId, {
      amountCoins: 3_000,
      method: PayoutMethod.JAZZCASH,
      payoutDetails: "wallet-1234",
    })).rejects.toThrow("outstanding reward debt");

    await prisma.walletEntry.create({
      data: {
        userId,
        type: LedgerType.EARNING,
        status: LedgerStatus.PENDING,
        amountCoins: 7_000,
        reference: nextId("future-reward"),
        description: "Future reward",
        releaseAt: new Date("2020-01-01T00:00:00.000Z"),
      },
    });
    expect(await releaseMaturedPendingRewards(new Date("2020-01-02T00:00:00.000Z"))).toMatchObject({ count: 1 });
    expect(await getAvailableCoins(userId)).toBe(2_000);
    expect(await prisma.walletDebt.aggregate({
      where: { userId },
      _sum: { outstandingCoins: true },
    })).toMatchObject({ _sum: { outstandingCoins: 0 } });
    expect(await prisma.debtRepayment.aggregate({
      where: { debt: { userId } },
      _sum: { amountCoins: true },
    })).toMatchObject({ _sum: { amountCoins: 5_000 } });
  });

  it("restores a prior debt repayment if its source reward is later reversed", async () => {
    const priorTransactionId = nextId("prior-conversion");
    const rewardTransactionId = nextId("repayment-conversion");
    transactionIds.push(priorTransactionId, rewardTransactionId);
    const [priorTransaction, rewardTransaction] = await Promise.all([
      prisma.providerTransaction.create({
        data: {
          provider: NetworkProvider.CPX,
          externalTransactionId: priorTransactionId,
          userId,
          netRevenueCents: 100,
          userCoins: 700,
          referrerCoins: 0,
          platformCoinsEquivalent: 300,
          status: ProviderTransactionStatus.REVERSED,
          reversedAt: new Date(),
        },
      }),
      prisma.providerTransaction.create({
        data: {
          provider: NetworkProvider.CPX,
          externalTransactionId: rewardTransactionId,
          userId,
          netRevenueCents: 100,
          userCoins: 700,
          referrerCoins: 0,
          platformCoinsEquivalent: 300,
        },
      }),
    ]);
    await prisma.walletDebt.create({
      data: {
        userId,
        providerTransactionId: priorTransaction.id,
        reference: nextId("prior-debt"),
        amountCoins: 500,
        outstandingCoins: 500,
      },
    });
    await prisma.walletEntry.create({
      data: {
        userId,
        providerTransactionId: rewardTransaction.id,
        type: LedgerType.EARNING,
        status: LedgerStatus.PENDING,
        amountCoins: 700,
        reference: `network:CPX:${rewardTransactionId}:user`,
        description: "Reward used to repay earlier debt",
        releaseAt: new Date("2020-01-01T00:00:00.000Z"),
      },
    });
    await addAvailableCoins(userId, 3_000);
    await releaseMaturedPendingRewards(new Date("2020-01-02T00:00:00.000Z"));

    await processMockPostback(NetworkProvider.CPX, {
      eventId: nextId("repayment-reversal"),
      transactionId: rewardTransactionId,
      action: "reversal",
    });

    expect(await getAvailableCoins(userId)).toBe(3_000);
    expect(await prisma.walletDebt.aggregate({
      where: { userId, providerTransactionId: priorTransaction.id },
      _sum: { outstandingCoins: true },
    })).toMatchObject({ _sum: { outstandingCoins: 500 } });
    expect(await prisma.debtRepayment.findFirstOrThrow({
      where: { sourceEntry: { providerTransactionId: rewardTransaction.id } },
    })).toMatchObject({ status: "REVERSED", amountCoins: 500 });
  });
});
