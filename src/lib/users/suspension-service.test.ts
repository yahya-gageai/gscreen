import { randomUUID } from "node:crypto";
import { AdminAuditAction, LedgerStatus, LedgerType, UserRole } from "@prisma/client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { setUserSuspended } from "./suspension-service";

let userIds: string[] = [];
let adminId = "";
let userId = "";
let walletReference = "";

async function createUser(role = UserRole.USER) {
  const suffix = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: `suspension-${suffix}@example.test`,
      passwordHash: "test-only",
      referralCode: `suspension-${suffix}`,
      role,
    },
    select: { id: true },
  });
  userIds.push(user.id);
  return user.id;
}

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  userIds = [];
  adminId = await createUser(UserRole.ADMIN);
  userId = await createUser();
  walletReference = `suspension-balance-${randomUUID()}`;
  await prisma.walletEntry.create({
    data: {
      userId,
      type: LedgerType.ADMIN_ADJUSTMENT,
      status: LedgerStatus.AVAILABLE,
      amountCoins: 4_500,
      reference: walletReference,
      description: "Test balance",
    },
  });
});

afterEach(async () => {
  await prisma.adminAuditLog.deleteMany({ where: { adminId: { in: userIds } } });
  await prisma.walletEntry.deleteMany({ where: { reference: walletReference } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("user suspension", () => {
  it("suspends and restores a user, logs both actions, and leaves balances unchanged", async () => {
    const now = new Date("2027-01-01T12:00:00.000Z");
    const beforeBalance = await prisma.walletEntry.aggregate({
      where: { userId },
      _sum: { amountCoins: true },
    });

    expect(await setUserSuspended(adminId, userId, true, now)).toEqual({ id: userId, suspendedAt: now });
    expect(await setUserSuspended(adminId, userId, false, now)).toEqual({ id: userId, suspendedAt: null });

    const [afterBalance, auditLogs] = await Promise.all([
      prisma.walletEntry.aggregate({ where: { userId }, _sum: { amountCoins: true } }),
      prisma.adminAuditLog.findMany({ where: { adminId, targetId: userId }, orderBy: { action: "asc" } }),
    ]);
    expect(afterBalance._sum.amountCoins).toBe(beforeBalance._sum.amountCoins);
    expect(auditLogs.map((log) => log.action).sort()).toEqual([
      AdminAuditAction.USER_RESTORED,
      AdminAuditAction.USER_SUSPENDED,
    ]);
  });
});