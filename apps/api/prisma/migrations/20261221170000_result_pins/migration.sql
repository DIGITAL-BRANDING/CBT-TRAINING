-- Add K-Tech result checker PINs to the existing service order kind enum.
ALTER TYPE "ServiceOrderKind" ADD VALUE IF NOT EXISTS 'PIN';
ALTER TABLE "ServiceOrder" ADD COLUMN "providerData" JSONB;
