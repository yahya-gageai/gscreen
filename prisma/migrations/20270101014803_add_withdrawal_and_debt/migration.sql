-- CreateEnum
CREATE TYPE "WithdrawalStatus" AS ENUM ('PENDING', 'PAID', 'REJECTED');

-- CreateEnum
CREATE TYPE "PayoutMethod" AS ENUM ('JAZZCASH', 'EASYPAISA', 'BANK');

-- CreateEnum
CREATE TYPE "AdminAuditAction" AS ENUM ('WITHDRAWAL_APPROVED', 'WITHDRAWAL_REJECTED');

-- CreateEnum
CREATE TYPE "DebtRepaymentStatus" AS ENUM ('APPLIED', 'REVERSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "LedgerType" ADD VALUE 'WITHDRAWAL_REFUND';
ALTER TYPE "LedgerType" ADD VALUE 'DEBT_REPAYMENT';

-- AlterTable
ALTER TABLE "WalletEntry" ADD COLUMN     "providerTransactionId" TEXT,
ADD COLUMN     "withdrawalId" TEXT;

-- CreateTable
CREATE TABLE "Withdrawal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amountCoins" INTEGER NOT NULL,
    "method" "PayoutMethod" NOT NULL,
    "payoutDetails" TEXT NOT NULL,
    "status" "WithdrawalStatus" NOT NULL DEFAULT 'PENDING',
    "riskFlags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "paymentReference" TEXT,
    "reviewNote" TEXT,
    "reviewedById" TEXT,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "Withdrawal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAuditLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" "AdminAuditAction" NOT NULL,
    "targetId" TEXT NOT NULL,
    "details" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WalletDebt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "providerTransactionId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "amountCoins" INTEGER NOT NULL,
    "outstandingCoins" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WalletDebt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DebtRepayment" (
    "id" TEXT NOT NULL,
    "debtId" TEXT NOT NULL,
    "sourceEntryId" TEXT NOT NULL,
    "ledgerEntryId" TEXT NOT NULL,
    "amountCoins" INTEGER NOT NULL,
    "status" "DebtRepaymentStatus" NOT NULL DEFAULT 'APPLIED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),

    CONSTRAINT "DebtRepayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Withdrawal_userId_status_requestedAt_idx" ON "Withdrawal"("userId", "status", "requestedAt");

-- CreateIndex
CREATE INDEX "Withdrawal_status_requestedAt_idx" ON "Withdrawal"("status", "requestedAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_adminId_createdAt_idx" ON "AdminAuditLog"("adminId", "createdAt");

-- CreateIndex
CREATE INDEX "AdminAuditLog_targetId_createdAt_idx" ON "AdminAuditLog"("targetId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WalletDebt_reference_key" ON "WalletDebt"("reference");

-- CreateIndex
CREATE INDEX "WalletDebt_userId_outstandingCoins_createdAt_idx" ON "WalletDebt"("userId", "outstandingCoins", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "DebtRepayment_ledgerEntryId_key" ON "DebtRepayment"("ledgerEntryId");

-- CreateIndex
CREATE INDEX "DebtRepayment_sourceEntryId_status_idx" ON "DebtRepayment"("sourceEntryId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "DebtRepayment_debtId_sourceEntryId_key" ON "DebtRepayment"("debtId", "sourceEntryId");

-- CreateIndex
CREATE INDEX "WalletEntry_withdrawalId_idx" ON "WalletEntry"("withdrawalId");

-- CreateIndex
CREATE INDEX "WalletEntry_providerTransactionId_status_idx" ON "WalletEntry"("providerTransactionId", "status");

-- AddForeignKey
ALTER TABLE "WalletEntry" ADD CONSTRAINT "WalletEntry_withdrawalId_fkey" FOREIGN KEY ("withdrawalId") REFERENCES "Withdrawal"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletEntry" ADD CONSTRAINT "WalletEntry_providerTransactionId_fkey" FOREIGN KEY ("providerTransactionId") REFERENCES "ProviderTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Withdrawal" ADD CONSTRAINT "Withdrawal_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminAuditLog" ADD CONSTRAINT "AdminAuditLog_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletDebt" ADD CONSTRAINT "WalletDebt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletDebt" ADD CONSTRAINT "WalletDebt_providerTransactionId_fkey" FOREIGN KEY ("providerTransactionId") REFERENCES "ProviderTransaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DebtRepayment" ADD CONSTRAINT "DebtRepayment_debtId_fkey" FOREIGN KEY ("debtId") REFERENCES "WalletDebt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DebtRepayment" ADD CONSTRAINT "DebtRepayment_sourceEntryId_fkey" FOREIGN KEY ("sourceEntryId") REFERENCES "WalletEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DebtRepayment" ADD CONSTRAINT "DebtRepayment_ledgerEntryId_fkey" FOREIGN KEY ("ledgerEntryId") REFERENCES "WalletEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
