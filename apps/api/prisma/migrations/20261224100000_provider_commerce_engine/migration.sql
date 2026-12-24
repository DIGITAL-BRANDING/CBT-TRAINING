-- Phase 3: provider and commerce foundation.
-- Existing ServiceOrder and provider classes remain compatible; these tables add
-- normalized provider state, product mappings and an immutable webhook inbox.

CREATE TYPE "ProviderCode" AS ENUM ('KTECH', 'KATPAY', 'ALOC');
CREATE TYPE "CommerceProductKind" AS ENUM ('AIRTIME', 'DATA', 'EXAM_PIN', 'JAMB_SERVICE', 'WALLET_FUNDING', 'PAYOUT', 'QUESTION_CONTENT');
CREATE TYPE "ProviderTransactionStatus" AS ENUM ('CREATED', 'SUBMITTED', 'PENDING', 'COMPLETED', 'FAILED', 'REVIEW');
CREATE TYPE "ProviderWebhookStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'IGNORED', 'FAILED');

CREATE TABLE "Provider" (
    "id" TEXT NOT NULL,
    "code" "ProviderCode" NOT NULL,
    "name" TEXT NOT NULL,
    "baseUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Provider_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommerceProduct" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "CommerceProductKind" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CommerceProduct_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderProduct" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "externalCode" TEXT NOT NULL,
    "supplierPriceKobo" INTEGER,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderProduct_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderTransaction" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "productId" TEXT,
    "serviceOrderId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "externalReference" TEXT,
    "status" "ProviderTransactionStatus" NOT NULL DEFAULT 'CREATED',
    "providerStatus" TEXT,
    "request" JSONB,
    "response" JSONB,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ProviderTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderWebhookEvent" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT,
    "status" "ProviderWebhookStatus" NOT NULL DEFAULT 'RECEIVED',
    "payload" JSONB NOT NULL,
    "errorMessage" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    CONSTRAINT "ProviderWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Provider_code_key" ON "Provider"("code");
CREATE UNIQUE INDEX "CommerceProduct_code_key" ON "CommerceProduct"("code");
CREATE INDEX "CommerceProduct_kind_active_idx" ON "CommerceProduct"("kind", "active");
CREATE UNIQUE INDEX "ProviderProduct_providerId_externalCode_key" ON "ProviderProduct"("providerId", "externalCode");
CREATE UNIQUE INDEX "ProviderProduct_providerId_productId_key" ON "ProviderProduct"("providerId", "productId");
CREATE INDEX "ProviderProduct_productId_active_idx" ON "ProviderProduct"("productId", "active");
CREATE UNIQUE INDEX "ProviderTransaction_serviceOrderId_key" ON "ProviderTransaction"("serviceOrderId");
CREATE UNIQUE INDEX "ProviderTransaction_idempotencyKey_key" ON "ProviderTransaction"("idempotencyKey");
CREATE INDEX "ProviderTransaction_providerId_status_createdAt_idx" ON "ProviderTransaction"("providerId", "status", "createdAt");
CREATE INDEX "ProviderTransaction_externalReference_idx" ON "ProviderTransaction"("externalReference");
CREATE UNIQUE INDEX "ProviderWebhookEvent_providerId_eventId_key" ON "ProviderWebhookEvent"("providerId", "eventId");
CREATE INDEX "ProviderWebhookEvent_status_receivedAt_idx" ON "ProviderWebhookEvent"("status", "receivedAt");

ALTER TABLE "ProviderProduct" ADD CONSTRAINT "ProviderProduct_providerId_fkey"
  FOREIGN KEY ("providerId") REFERENCES "Provider"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProviderProduct" ADD CONSTRAINT "ProviderProduct_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "CommerceProduct"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProviderTransaction" ADD CONSTRAINT "ProviderTransaction_providerId_fkey"
  FOREIGN KEY ("providerId") REFERENCES "Provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProviderTransaction" ADD CONSTRAINT "ProviderTransaction_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "CommerceProduct"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProviderTransaction" ADD CONSTRAINT "ProviderTransaction_serviceOrderId_fkey"
  FOREIGN KEY ("serviceOrderId") REFERENCES "ServiceOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProviderWebhookEvent" ADD CONSTRAINT "ProviderWebhookEvent_providerId_fkey"
  FOREIGN KEY ("providerId") REFERENCES "Provider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "Provider" ("id", "code", "name", "baseUrl", "active", "createdAt", "updatedAt") VALUES
  (md5('provider-KTECH'), 'KTECH'::"ProviderCode", 'K-Tech Solutions', 'https://k-tech.com.ng/api/v1', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-KATPAY'), 'KATPAY'::"ProviderCode", 'KatPay', NULL, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-ALOC'), 'ALOC'::"ProviderCode", 'ALOC Station', 'https://dev.aloc.com.ng/api/v1', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "CommerceProduct" ("id", "code", "name", "kind", "active", "createdAt", "updatedAt") VALUES
  (md5('commerce-product-AIRTIME'), 'AIRTIME', 'Airtime', 'AIRTIME'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('commerce-product-DATA'), 'DATA', 'Mobile data', 'DATA'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('commerce-product-EXAM_PIN'), 'EXAM_PIN', 'Exam result token', 'EXAM_PIN'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('commerce-product-JAMB_SERVICE'), 'JAMB_SERVICE', 'JAMB service', 'JAMB_SERVICE'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('commerce-product-WALLET_FUNDING'), 'WALLET_FUNDING', 'Wallet funding', 'WALLET_FUNDING'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('commerce-product-PAYOUT'), 'PAYOUT', 'Bank payout', 'PAYOUT'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('commerce-product-QUESTION_CONTENT'), 'QUESTION_CONTENT', 'Question content', 'QUESTION_CONTENT'::"CommerceProductKind", true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "ProviderProduct" ("id", "providerId", "productId", "externalCode", "active", "createdAt", "updatedAt") VALUES
  (md5('provider-product-KTECH-AIRTIME'), md5('provider-KTECH'), md5('commerce-product-AIRTIME'), 'airtime', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-product-KTECH-DATA'), md5('provider-KTECH'), md5('commerce-product-DATA'), 'data', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-product-KTECH-EXAM_PIN'), md5('provider-KTECH'), md5('commerce-product-EXAM_PIN'), 'result-pins', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-product-KTECH-JAMB_SERVICE'), md5('provider-KTECH'), md5('commerce-product-JAMB_SERVICE'), 'identity-jamb', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-product-KATPAY-WALLET_FUNDING'), md5('provider-KATPAY'), md5('commerce-product-WALLET_FUNDING'), 'virtual-account-funding', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-product-KATPAY-PAYOUT'), md5('provider-KATPAY'), md5('commerce-product-PAYOUT'), 'bank-payout', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  (md5('provider-product-ALOC-QUESTION_CONTENT'), md5('provider-ALOC'), md5('commerce-product-QUESTION_CONTENT'), 'questions', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
