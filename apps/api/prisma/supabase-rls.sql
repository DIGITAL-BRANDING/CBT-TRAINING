-- Run once after `prisma migrate` on Supabase (npm run db:rls), and again after adding tables.
--
-- Why: Supabase exposes every table in the `public` schema through its REST Data API, reachable with
-- the public "anon" key that ships inside client apps. Enabling Row Level Security with NO policies
-- denies all of that access. Our NestJS API is unaffected: it connects as the `postgres` role, which
-- bypasses RLS. All data access goes through the API, which enforces roles and hides correct answers.

ALTER TABLE "User"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExamBody"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Subject"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Topic"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Question"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Option"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ImportBatch"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ExamSession"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SessionQuestion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SessionAnswer"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ServiceOrder"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Wallet"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WalletTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssistRequest"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssistService"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Book"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BookPurchase"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FileAsset"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LessonRequest"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NewsPost"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EducationNews"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PlatformSetting"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TeacherProfile"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AdminSession"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Permission"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RolePermission"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RefreshSession"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ContactVerification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AuditEvent"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PlatformNotification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NotificationRead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PushSubscription" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PushDelivery" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LedgerAccount"    ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LedgerTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LedgerEntry"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Provider"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CommerceProduct"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProviderProduct"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProviderTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ProviderWebhookEvent" ENABLE ROW LEVEL SECURITY;
