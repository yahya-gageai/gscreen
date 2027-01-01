import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { LedgerStatus, LedgerType, NetworkProvider, ProviderTransactionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cpxAdapter } from "./cpx";
import { signMockPostback, type MockPostback } from "./mock-adapter";
import { releaseMaturedPendingRewards } from "./pending-rewards";
import { PostbackUserSuspendedError, processMockPostback } from "./postback-service";

const mockSecret = "test-only-cpx-secret-for-postback-tests";
let userIds: string[] = [];
let transactionIds: string[] = [];
let userId = "";
let referrerId = "";

function nextId(prefix: string) {
  return `${prefix}-${randomUUID()}`;
}

function makeCreditEvent() {
  const transactionId = nextId("conversion");
  const event = {
    eventId: nextId("event"),
    transactionId,
    action: "credit" as const,
    userId,
    netRevenueCents: 100,
  };
  transactionIds.push(transactionId);
  return event;
}

async function deliverMockPostback(event: MockPostback, signature = signMockPostback(JSON.stringify(event), mockSecret)) {
  const rawBody = JSON.stringify(event);
  if (!cpxAdapter.verify(rawBody, signature)) return { status: "rejected" as const };
  return processMockPostback(cpxAdapter.provider, cpxAdapter.parse(rawBody));
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  userIds = [];
  transactionIds = [];
  process.env.MOCK_CPX_SECRET = mockSecret;

  const suffix = randomUUID();
  const referrer = await prisma.user.create({
    data: {
      email: `referrer-${suffix}@example.test`,
      passwordHash: "test-only",
      referralCode: `ref-${suffix}`,
    },
    select: { id: true },
  });
  const user = await prisma.user.create({
    data: {
      email: `earner-${suffix}@example.test`,
      passwordHash: "test-only",
      referralCode: `user-${suffix}`,
      referredById: referrer.id,
    },
    select: { id: true },
  });
  userId = user.id;
  referrerId = referrer.id;
  userIds.push(user.id, referrer.id);
});

afterEach(async () => {
  await prisma.postbackReceipt.deleteMany({
    where: { provider: NetworkProvider.CPX, externalTransactionId: { in: transactionIds } },
  });
  await prisma.walletEntry.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.providerTransaction.deleteMany({
    where: { provider: NetworkProvider.CPX, externalTransactionId: { in: transactionIds } },
  });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

afterAll(async () => {
  delete process.env.MOCK_CPX_SECRET;
  await prisma.$disconnect();
});

describe("mock network postbacks", () => {
  it("rejects a fake signature before processing a callback", async () => {
    const event = makeCreditEvent();
    const rawBody = JSON.stringify(event);
    const fakeSignature = "0".repeat(64);

    expect(cpxAdapter.verify(rawBody, fakeSignature)).toBe(false);
    expect(cpxAdapter.verify(rawBody, signMockPostback(rawBody, mockSecret))).toBe(true);
    expect(await deliverMockPostback(event, fakeSignature)).toEqual({ status: "rejected" });
    expect(await prisma.providerTransaction.count({
      where: { provider: NetworkProvider.CPX, externalTransactionId: event.transactionId },
    })).toBe(0);
  });

  it("credits a signed duplicate postback only once", async () => {
    const event = makeCreditEvent();
    const first = await deliverMockPostback(event);
    const duplicate = await deliverMockPostback(event);

    expect(first).toEqual({ status: "credited", userCoins: 700, referrerCoins: 100 });
    expect(duplicate).toEqual({ status: "duplicate" });
    expect(await prisma.providerTransaction.count({
      where: { provider: NetworkProvider.CPX, externalTransactionId: event.transactionId },
    })).toBe(1);
    expect(await prisma.walletEntry.count({
      where: { reference: { startsWith: `network:CPX:${event.transactionId}:` } },
    })).toBe(2);
  });

  it("does not credit a suspended participant", async () => {
    const event = makeCreditEvent();
    await prisma.user.update({ where: { id: userId }, data: { suspendedAt: new Date() } });

    await expect(deliverMockPostback(event)).rejects.toBeInstanceOf(PostbackUserSuspendedError);
    expect(await prisma.providerTransaction.count({
      where: { provider: NetworkProvider.CPX, externalTransactionId: event.transactionId },
    })).toBe(0);
    expect(await prisma.walletEntry.count({ where: { userId } })).toBe(0);
  });

  it("does not award referral coins to a suspended referrer", async () => {
    const event = makeCreditEvent();
    await prisma.user.update({ where: { id: referrerId }, data: { suspendedAt: new Date() } });

    expect(await deliverMockPostback(event)).toEqual({ status: "credited", userCoins: 700, referrerCoins: 0 });
    expect(await prisma.walletEntry.count({ where: { userId: referrerId } })).toBe(0);
    expect(await prisma.providerTransaction.findUniqueOrThrow({
      where: { provider_externalTransactionId: { provider: NetworkProvider.CPX, externalTransactionId: event.transactionId } },
    })).toMatchObject({ referrerId: null, referrerCoins: 0, platformCoinsEquivalent: 300 });
  });

  it("reverses an available reward and its one-level referral credit", async () => {
    const credit = makeCreditEvent();
    await deliverMockPostback(credit);
    await prisma.walletEntry.updateMany({
      where: { reference: { startsWith: `network:CPX:${credit.transactionId}:` } },
      data: { status: LedgerStatus.AVAILABLE },
    });

    const reversal = {
      eventId: nextId("reversal"),
      transactionId: credit.transactionId,
      action: "reversal" as const,
    };
    expect(await deliverMockPostback(reversal)).toEqual({ status: "reversed" });

    const [userBalance, referrerBalance, reversalEntries, transaction] = await Promise.all([
      prisma.walletEntry.aggregate({
        where: { userId, status: LedgerStatus.AVAILABLE },
        _sum: { amountCoins: true },
      }),
      prisma.walletEntry.aggregate({
        where: { userId: referrerId, status: LedgerStatus.AVAILABLE },
        _sum: { amountCoins: true },
      }),
      prisma.walletEntry.findMany({
        where: { userId: { in: [userId, referrerId] }, type: LedgerType.REVERSAL },
        select: { amountCoins: true },
      }),
      prisma.providerTransaction.findUniqueOrThrow({
        where: { provider_externalTransactionId: { provider: NetworkProvider.CPX, externalTransactionId: credit.transactionId } },
      }),
    ]);

    expect(userBalance._sum.amountCoins).toBe(0);
    expect(referrerBalance._sum.amountCoins).toBe(0);
    expect(reversalEntries.map((entry) => entry.amountCoins).sort((a, b) => a - b)).toEqual([-700, -100]);
    expect(transaction.status).toBe(ProviderTransactionStatus.REVERSED);
  });

  it("applies the 70/10/20 split to recorded revenue", async () => {
    const event = makeCreditEvent();
    await deliverMockPostback(event);

    const transaction = await prisma.providerTransaction.findUniqueOrThrow({
      where: { provider_externalTransactionId: { provider: NetworkProvider.CPX, externalTransactionId: event.transactionId } },
    });

    expect(transaction.netRevenueCents).toBe(100);
    expect(transaction.userCoins).toBe(700);
    expect(transaction.referrerCoins).toBe(100);
    expect(transaction.platformCoinsEquivalent).toBe(200);
    expect(transaction.userCoins + transaction.referrerCoins + transaction.platformCoinsEquivalent).toBe(transaction.netRevenueCents * 10);
  });

  it("releases pending reward entries only after their release time", async () => {
    const event = makeCreditEvent();
    await deliverMockPostback(event);

    await prisma.walletEntry.updateMany({
      where: { reference: { startsWith: `network:CPX:${event.transactionId}:` } },
      data: { releaseAt: new Date("2020-01-01T00:00:00.000Z") },
    });
    expect(await releaseMaturedPendingRewards(new Date("2019-12-31T23:59:59.000Z"))).toMatchObject({ count: 0 });
    expect(await releaseMaturedPendingRewards(new Date("2020-01-01T00:00:00.000Z"))).toMatchObject({ count: 2 });
  });

  it("leaves a suspended user's matured rewards pending", async () => {
    const event = makeCreditEvent();
    await deliverMockPostback(event);
    await prisma.walletEntry.updateMany({
      where: { reference: { startsWith: `network:CPX:${event.transactionId}:` } },
      data: { releaseAt: new Date("2020-01-01T00:00:00.000Z") },
    });
    await prisma.user.update({ where: { id: userId }, data: { suspendedAt: new Date() } });

    expect(await releaseMaturedPendingRewards(new Date("2020-01-01T00:00:00.000Z"))).toMatchObject({ count: 1 });
    expect(await prisma.walletEntry.findUniqueOrThrow({
      where: { reference: `network:CPX:${event.transactionId}:user` },
    })).toMatchObject({ status: LedgerStatus.PENDING, amountCoins: 700 });
    expect(await prisma.walletEntry.findUniqueOrThrow({
      where: { reference: `network:CPX:${event.transactionId}:referrer` },
    })).toMatchObject({ status: LedgerStatus.AVAILABLE, amountCoins: 100 });
  });
});
