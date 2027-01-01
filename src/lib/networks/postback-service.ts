import { createHash } from "node:crypto";
import { LedgerStatus, LedgerType, PostbackAction, Prisma, ProviderTransactionStatus, type NetworkProvider } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PENDING_DAYS_MAX, splitNetRevenueCents } from "@/lib/reward-policy";
import { recordReversalDebt, restoreDebtRepayments } from "@/lib/withdrawals/service";
import type { MockPostback } from "./mock-adapter";

export class PostbackNotFoundError extends Error {}
export class PostbackConflictError extends Error {}
export class PostbackUserSuspendedError extends Error {}

type PostbackResult =
  | { status: "credited"; userCoins: number; referrerCoins: number }
  | { status: "reversed" | "already_reversed" }
  | { status: "duplicate" };

function isUniqueConstraintError(error: unknown): error is Prisma.PrismaClientKnownRequestError {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function payloadHash(event: MockPostback): string {
  return createHash("sha256").update(JSON.stringify(event)).digest("hex");
}

function walletReference(provider: NetworkProvider, transactionId: string, recipient: "user" | "referrer" | "reversal-user" | "reversal-referrer") {
  return `network:${provider}:${transactionId}:${recipient}`;
}

export async function processMockPostback(
  provider: NetworkProvider,
  event: MockPostback,
  now = new Date(),
): Promise<PostbackResult> {
  const hash = payloadHash(event);

  try {
    return await prisma.$transaction(async (tx) => {
      const receiptWhere = { provider_eventId: { provider, eventId: event.eventId } };
      const existingReceipt = await tx.postbackReceipt.findUnique({ where: receiptWhere });
      if (existingReceipt) {
        if (
          existingReceipt.externalTransactionId !== event.transactionId ||
          existingReceipt.action !== (event.action === "credit" ? PostbackAction.CREDIT : PostbackAction.REVERSAL) ||
          existingReceipt.payloadHash !== hash
        ) {
          throw new PostbackConflictError("A postback event ID was reused with different data.");
        }
        return { status: "duplicate" };
      }

      const action = event.action === "credit" ? PostbackAction.CREDIT : PostbackAction.REVERSAL;
      if (event.action === "credit") {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${event.userId} FOR UPDATE`;
        const existingTransaction = await tx.providerTransaction.findUnique({
          where: { provider_externalTransactionId: { provider, externalTransactionId: event.transactionId } },
        });
        if (existingTransaction) throw new PostbackConflictError("A conversion transaction ID was already processed.");

        const user = await tx.user.findUnique({
          where: { id: event.userId },
          select: {
            id: true,
            suspendedAt: true,
            referredById: true,
          },
        });
        if (!user) throw new PostbackNotFoundError("The postback user does not exist.");
        if (user.suspendedAt) throw new PostbackUserSuspendedError("Suspended users cannot earn rewards.");

        let activeReferrerId: string | null = null;
        if (user.referredById) {
          await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${user.referredById} FOR UPDATE`;
          const referrer = await tx.user.findUnique({
            where: { id: user.referredById },
            select: { suspendedAt: true },
          });
          if (referrer && !referrer.suspendedAt) activeReferrerId = user.referredById;
        }
        const split = splitNetRevenueCents(event.netRevenueCents, activeReferrerId !== null);
        const releaseAt = new Date(now.getTime() + PENDING_DAYS_MAX * 24 * 60 * 60 * 1000);
        const transaction = await tx.providerTransaction.create({
          data: {
            provider,
            externalTransactionId: event.transactionId,
            userId: user.id,
            referrerId: activeReferrerId,
            netRevenueCents: event.netRevenueCents,
            userCoins: split.userCoins,
            referrerCoins: split.referrerCoins,
            platformCoinsEquivalent: split.platformCoinsEquivalent,
          },
        });
        await tx.walletEntry.create({
          data: {
            userId: user.id,
            providerTransactionId: transaction.id,
            type: LedgerType.EARNING,
            status: LedgerStatus.PENDING,
            amountCoins: split.userCoins,
            reference: walletReference(provider, event.transactionId, "user"),
            description: `${provider} mock reward`,
            releaseAt,
          },
        });
        if (activeReferrerId && split.referrerCoins > 0) {
          await tx.walletEntry.create({
            data: {
              userId: activeReferrerId,
              providerTransactionId: transaction.id,
              type: LedgerType.REFERRAL_EARNING,
              status: LedgerStatus.PENDING,
              amountCoins: split.referrerCoins,
              reference: walletReference(provider, event.transactionId, "referrer"),
              description: `${provider} mock referral reward`,
              releaseAt,
            },
          });
        }
        await tx.postbackReceipt.create({
          data: {
            provider,
            eventId: event.eventId,
            externalTransactionId: event.transactionId,
            action,
            payloadHash: hash,
          },
        });
        return { status: "credited", userCoins: split.userCoins, referrerCoins: split.referrerCoins };
      }

      const transaction = await tx.providerTransaction.findUnique({
        where: { provider_externalTransactionId: { provider, externalTransactionId: event.transactionId } },
      });
      if (!transaction) throw new PostbackNotFoundError("The conversion to reverse does not exist.");
      const affectedUserIds = [...new Set([transaction.userId, transaction.referrerId].filter((id): id is string => id !== null))].sort();
      for (const userId of affectedUserIds) {
        await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
      }

      await tx.postbackReceipt.create({
        data: {
          provider,
          eventId: event.eventId,
          externalTransactionId: event.transactionId,
          action,
          payloadHash: hash,
        },
      });
      if (transaction.status === ProviderTransactionStatus.REVERSED) {
        return { status: "already_reversed" };
      }

      const updated = await tx.providerTransaction.updateMany({
        where: { id: transaction.id, status: ProviderTransactionStatus.CREDITED },
        data: { status: ProviderTransactionStatus.REVERSED, reversedAt: now },
      });
      if (updated.count !== 1) return { status: "already_reversed" };

      const references = [
        walletReference(provider, event.transactionId, "user"),
        walletReference(provider, event.transactionId, "referrer"),
      ];
      const originalEntries = await tx.walletEntry.findMany({ where: { reference: { in: references } } });
      for (const entry of originalEntries) {
        if (entry.status === LedgerStatus.PENDING) {
          await tx.walletEntry.update({
            where: { id: entry.id },
            data: { status: LedgerStatus.REVERSED },
          });
        } else if (entry.status === LedgerStatus.AVAILABLE) {
          const recipient = entry.type === LedgerType.REFERRAL_EARNING ? "referrer" : "user";
          await restoreDebtRepayments(tx, entry.id, now);
          const balance = await tx.walletEntry.aggregate({
            where: { userId: entry.userId, status: LedgerStatus.AVAILABLE },
            _sum: { amountCoins: true },
          });
          const recoveredCoins = Math.min(entry.amountCoins, Math.max(0, balance._sum.amountCoins ?? 0));
          if (recoveredCoins > 0) {
            await tx.walletEntry.create({
              data: {
                userId: entry.userId,
                providerTransactionId: transaction.id,
                type: LedgerType.REVERSAL,
                status: LedgerStatus.AVAILABLE,
                amountCoins: -recoveredCoins,
                reference: walletReference(provider, event.transactionId, `reversal-${recipient}`),
                description: `${provider} mock reward reversal`,
              },
            });
          }
          const outstandingCoins = entry.amountCoins - recoveredCoins;
          if (outstandingCoins > 0) {
            await recordReversalDebt(tx, {
              userId: entry.userId,
              providerTransactionId: transaction.id,
              provider,
              externalTransactionId: event.transactionId,
              recipient,
              amountCoins: outstandingCoins,
            });
          }
        }
      }
      return { status: "reversed" };
    });
  } catch (error) {
    if (error instanceof PostbackConflictError || error instanceof PostbackNotFoundError) throw error;
    if (isUniqueConstraintError(error)) {
      const receipt = await prisma.postbackReceipt.findUnique({
        where: { provider_eventId: { provider, eventId: event.eventId } },
      });
      if (receipt) {
        if (receipt.payloadHash === hash && receipt.externalTransactionId === event.transactionId) {
          return { status: "duplicate" };
        }
        throw new PostbackConflictError("A postback event ID was reused with different data.");
      }
      throw new PostbackConflictError("A conversion transaction ID was already processed.");
    }
    throw error;
  }
}
