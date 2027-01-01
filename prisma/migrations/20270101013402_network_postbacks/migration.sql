-- CreateEnum
CREATE TYPE "NetworkProvider" AS ENUM ('CPX', 'AYET', 'LOOTABLY', 'BITLABS');

-- CreateEnum
CREATE TYPE "ProviderTransactionStatus" AS ENUM ('CREDITED', 'REVERSED');

-- CreateEnum
CREATE TYPE "PostbackAction" AS ENUM ('CREDIT', 'REVERSAL');

-- CreateTable
CREATE TABLE "ProviderTransaction" (
    "id" TEXT NOT NULL,
    "provider" "NetworkProvider" NOT NULL,
    "externalTransactionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "referrerId" TEXT,
    "netRevenueCents" INTEGER NOT NULL,
    "userCoins" INTEGER NOT NULL,
    "referrerCoins" INTEGER NOT NULL,
    "status" "ProviderTransactionStatus" NOT NULL DEFAULT 'CREDITED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),

    CONSTRAINT "ProviderTransaction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PostbackReceipt" (
    "id" TEXT NOT NULL,
    "provider" "NetworkProvider" NOT NULL,
    "eventId" TEXT NOT NULL,
    "externalTransactionId" TEXT NOT NULL,
    "action" "PostbackAction" NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PostbackReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProviderTransaction_provider_externalTransactionId_key" ON "ProviderTransaction"("provider", "externalTransactionId");

-- CreateIndex
CREATE INDEX "PostbackReceipt_provider_externalTransactionId_idx" ON "PostbackReceipt"("provider", "externalTransactionId");

-- CreateIndex
CREATE UNIQUE INDEX "PostbackReceipt_provider_eventId_key" ON "PostbackReceipt"("provider", "eventId");

-- AddForeignKey
ALTER TABLE "ProviderTransaction" ADD CONSTRAINT "ProviderTransaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProviderTransaction" ADD CONSTRAINT "ProviderTransaction_referrerId_fkey" FOREIGN KEY ("referrerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PostbackReceipt" ADD CONSTRAINT "PostbackReceipt_provider_externalTransactionId_fkey" FOREIGN KEY ("provider", "externalTransactionId") REFERENCES "ProviderTransaction"("provider", "externalTransactionId") ON DELETE RESTRICT ON UPDATE CASCADE;
