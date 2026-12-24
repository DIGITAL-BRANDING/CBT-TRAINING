-- Phase 2: bounded double-entry ledger foundation.
-- Wallet.balanceKobo remains the compatibility projection; every new balance-changing
-- movement is posted to a balanced ledger transaction in the same database transaction.

CREATE TYPE "LedgerAccountType" AS ENUM ('ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY');
CREATE TYPE "LedgerEntrySide" AS ENUM ('DEBIT', 'CREDIT');
CREATE TYPE "LedgerTransactionStatus" AS ENUM ('POSTED', 'REVERSED');

CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "LedgerAccountType" NOT NULL,
    "walletId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LedgerTransaction" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "LedgerTransactionStatus" NOT NULL DEFAULT 'POSTED',
    "walletTransactionId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LedgerTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LedgerEntry" (
    "id" TEXT NOT NULL,
    "transactionId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "side" "LedgerEntrySide" NOT NULL,
    "amountKobo" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LedgerAccount_code_key" ON "LedgerAccount"("code");
CREATE UNIQUE INDEX "LedgerAccount_walletId_key" ON "LedgerAccount"("walletId");
CREATE INDEX "LedgerAccount_type_idx" ON "LedgerAccount"("type");
CREATE UNIQUE INDEX "LedgerTransaction_reference_key" ON "LedgerTransaction"("reference");
CREATE UNIQUE INDEX "LedgerTransaction_walletTransactionId_key" ON "LedgerTransaction"("walletTransactionId");
CREATE INDEX "LedgerTransaction_createdAt_idx" ON "LedgerTransaction"("createdAt");
CREATE INDEX "LedgerTransaction_status_createdAt_idx" ON "LedgerTransaction"("status", "createdAt");
CREATE INDEX "LedgerEntry_transactionId_idx" ON "LedgerEntry"("transactionId");
CREATE INDEX "LedgerEntry_accountId_createdAt_idx" ON "LedgerEntry"("accountId", "createdAt");

ALTER TABLE "LedgerAccount" ADD CONSTRAINT "LedgerAccount_walletId_fkey"
  FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LedgerTransaction" ADD CONSTRAINT "LedgerTransaction_walletTransactionId_fkey"
  FOREIGN KEY ("walletTransactionId") REFERENCES "WalletTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "LedgerTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_accountId_fkey"
  FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "LedgerAccount" ("id", "code", "name", "type", "createdAt", "updatedAt") VALUES
  (md5('system-account-SYSTEM_CASH'), 'SYSTEM_CASH', 'Platform cash and settlement', 'ASSET', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('system-account-SYSTEM_PROVIDER_PAYABLE'), 'SYSTEM_PROVIDER_PAYABLE', 'Provider payable clearing', 'LIABILITY', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('system-account-SYSTEM_PAYOUT_CLEARING'), 'SYSTEM_PAYOUT_CLEARING', 'Customer payout clearing', 'LIABILITY', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('system-account-SYSTEM_OPENING_EQUITY'), 'SYSTEM_OPENING_EQUITY', 'Opening balance equity', 'EQUITY', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Every existing wallet receives its own liability account. This is a projection bridge,
-- not a destructive rewrite of WalletTransaction history.
INSERT INTO "LedgerAccount" ("id", "code", "name", "type", "walletId", "createdAt", "updatedAt")
SELECT md5('wallet-ledger-account-' || w."id"), 'WALLET:' || w."id", 'Customer wallet ' || w."id", 'LIABILITY', w."id", w."createdAt", CURRENT_TIMESTAMP
FROM "Wallet" w;

-- Existing balances are introduced as one auditable opening snapshot. New movements use
-- source/provider accounts and never edit this opening transaction.
INSERT INTO "LedgerTransaction" ("id", "reference", "description", "status", "createdAt")
SELECT md5('opening-ledger-' || w."id"), 'LEDGER:OPENING:' || w."id", 'Opening wallet balance migration', 'POSTED', w."createdAt"
FROM "Wallet" w WHERE w."balanceKobo" > 0;

INSERT INTO "LedgerEntry" ("id", "transactionId", "accountId", "side", "amountKobo", "createdAt")
SELECT md5('opening-debit-' || w."id"), md5('opening-ledger-' || w."id"), md5('system-account-SYSTEM_OPENING_EQUITY'), 'DEBIT', w."balanceKobo", w."createdAt"
FROM "Wallet" w WHERE w."balanceKobo" > 0;

INSERT INTO "LedgerEntry" ("id", "transactionId", "accountId", "side", "amountKobo", "createdAt")
SELECT md5('opening-credit-' || w."id"), md5('opening-ledger-' || w."id"), md5('wallet-ledger-account-' || w."id"), 'CREDIT', w."balanceKobo", w."createdAt"
FROM "Wallet" w WHERE w."balanceKobo" > 0;
