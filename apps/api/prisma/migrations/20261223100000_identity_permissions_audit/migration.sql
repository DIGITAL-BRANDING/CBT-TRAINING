-- Phase 1: identity sessions, contact verification, permissions and audit events.
-- Existing roles remain valid; this migration adds a permission layer beside them.

CREATE TYPE "VerificationChannel" AS ENUM ('EMAIL', 'PHONE');

ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "phoneVerifiedAt" TIMESTAMP(3);

CREATE TABLE "Permission" (
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Permission_pkey" PRIMARY KEY ("code")
);

CREATE TABLE "RolePermission" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "permissionCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "RefreshSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RefreshSession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContactVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "VerificationChannel" NOT NULL,
    "destination" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContactVerification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RolePermission_role_permissionCode_key" ON "RolePermission"("role", "permissionCode");
CREATE INDEX "RolePermission_role_idx" ON "RolePermission"("role");
CREATE UNIQUE INDEX "RefreshSession_tokenHash_key" ON "RefreshSession"("tokenHash");
CREATE INDEX "RefreshSession_userId_revokedAt_expiresAt_idx" ON "RefreshSession"("userId", "revokedAt", "expiresAt");
CREATE UNIQUE INDEX "ContactVerification_tokenHash_key" ON "ContactVerification"("tokenHash");
CREATE INDEX "ContactVerification_userId_channel_verifiedAt_idx" ON "ContactVerification"("userId", "channel", "verifiedAt");
CREATE INDEX "ContactVerification_expiresAt_idx" ON "ContactVerification"("expiresAt");
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");
CREATE INDEX "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");
CREATE INDEX "AuditEvent_entityType_entityId_createdAt_idx" ON "AuditEvent"("entityType", "entityId", "createdAt");

ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionCode_fkey"
  FOREIGN KEY ("permissionCode") REFERENCES "Permission"("code") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RefreshSession" ADD CONSTRAINT "RefreshSession_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ContactVerification" ADD CONSTRAINT "ContactVerification_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

INSERT INTO "Permission" ("code", "description") VALUES
  ('admin.access', 'Access staff administration tools'),
  ('users.manage', 'View and manage user and staff accounts'),
  ('questions.import', 'Import question files'),
  ('questions.publish', 'Publish or archive questions'),
  ('content.manage', 'Manage books, news and learning content'),
  ('services.read', 'View service orders and requests'),
  ('services.manage', 'Manage paid student services'),
  ('pricing.manage', 'Change platform pricing'),
  ('finance.read', 'View wallet and financial reports'),
  ('finance.manage', 'Approve or reconcile financial operations'),
  ('teachers.manage', 'Review teachers and resolve lessons'),
  ('reports.read', 'View operational reports')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "RolePermission" ("id", "role", "permissionCode")
SELECT md5(random()::text || clock_timestamp()::text || "code"), 'ADMIN'::"Role", "code" FROM "Permission"
ON CONFLICT ("role", "permissionCode") DO NOTHING;

INSERT INTO "RolePermission" ("id", "role", "permissionCode") VALUES
  (md5(random()::text || clock_timestamp()::text || 'editor-admin'), 'EDITOR'::"Role", 'admin.access'),
  (md5(random()::text || clock_timestamp()::text || 'editor-import'), 'EDITOR'::"Role", 'questions.import'),
  (md5(random()::text || clock_timestamp()::text || 'editor-publish'), 'EDITOR'::"Role", 'questions.publish'),
  (md5(random()::text || clock_timestamp()::text || 'editor-content'), 'EDITOR'::"Role", 'content.manage'),
  (md5(random()::text || clock_timestamp()::text || 'editor-services'), 'EDITOR'::"Role", 'services.read')
ON CONFLICT ("role", "permissionCode") DO NOTHING;
