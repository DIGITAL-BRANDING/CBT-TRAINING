CREATE TYPE "ServiceOrderKind" AS ENUM ('AIRTIME', 'DATA', 'JAMB');
CREATE TYPE "ServiceOrderStatus" AS ENUM ('AWAITING_PAYMENT', 'PROCESSING', 'PENDING', 'COMPLETED', 'DECLINED', 'REVIEW');

CREATE TABLE "ServiceOrder" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "clientRequestId" TEXT NOT NULL,
  "kind" "ServiceOrderKind" NOT NULL,
  "status" "ServiceOrderStatus" NOT NULL DEFAULT 'AWAITING_PAYMENT',
  "details" JSONB NOT NULL,
  "providerReference" TEXT,
  "providerStatus" TEXT,
  "paymentReference" TEXT,
  "paidAmountKobo" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceOrder_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ServiceOrder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ServiceOrder_userId_clientRequestId_key" ON "ServiceOrder"("userId", "clientRequestId");
CREATE UNIQUE INDEX "ServiceOrder_paymentReference_key" ON "ServiceOrder"("paymentReference");
CREATE INDEX "ServiceOrder_status_createdAt_idx" ON "ServiceOrder"("status", "createdAt");
CREATE INDEX "ServiceOrder_userId_createdAt_idx" ON "ServiceOrder"("userId", "createdAt");
