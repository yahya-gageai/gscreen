/*
  Warnings:

  - Added the required column `platformCoinsEquivalent` to the `ProviderTransaction` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "ProviderTransaction" ADD COLUMN     "platformCoinsEquivalent" INTEGER NOT NULL;
