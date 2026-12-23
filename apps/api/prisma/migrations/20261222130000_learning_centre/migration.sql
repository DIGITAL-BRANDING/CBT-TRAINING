-- Learning centre: pricing, assistance requests, teachers and lessons, library, education news.
ALTER TYPE "WalletTransactionKind" ADD VALUE IF NOT EXISTS 'EARNING';

CREATE TYPE "AssistStatus" AS ENUM ('SUBMITTED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');
CREATE TYPE "TeacherStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "TeachingMode" AS ENUM ('ONLINE', 'PHYSICAL', 'BOTH');
CREATE TYPE "LessonStatus" AS ENUM ('REQUESTED', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'PAID', 'COMPLETED', 'DISPUTED', 'REFUNDED');
CREATE TYPE "BookCategory" AS ENUM ('NOVEL', 'TEXTBOOK', 'STUDY_GUIDE', 'OTHER');
CREATE TYPE "NewsCategory" AS ENUM ('JAMB', 'WAEC', 'NECO', 'ADMISSION', 'SCHOLARSHIP', 'GENERAL');

CREATE TABLE "PlatformSetting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
);

CREATE TABLE "FileAsset" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FileAsset_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistService" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "priceKobo" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "sort" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "AssistService_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AssistRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "clientRequestId" TEXT NOT NULL,
    "status" "AssistStatus" NOT NULL DEFAULT 'SUBMITTED',
    "priceKobo" INTEGER NOT NULL,
    "details" JSONB NOT NULL,
    "response" TEXT,
    "responseFileId" TEXT,
    "handledById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AssistRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeacherProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "qualifications" TEXT NOT NULL,
    "subjects" TEXT[],
    "levels" TEXT[],
    "state" TEXT NOT NULL,
    "town" TEXT NOT NULL,
    "mode" "TeachingMode" NOT NULL,
    "feeKobo" INTEGER NOT NULL,
    "phone" TEXT NOT NULL,
    "documentId" TEXT,
    "status" "TeacherStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TeacherProfile_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LessonRequest" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "lessons" INTEGER NOT NULL,
    "mode" "TeachingMode" NOT NULL,
    "totalKobo" INTEGER NOT NULL,
    "commissionKobo" INTEGER NOT NULL DEFAULT 0,
    "status" "LessonStatus" NOT NULL DEFAULT 'REQUESTED',
    "under18" BOOLEAN NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "disputeReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LessonRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Book" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "BookCategory" NOT NULL,
    "priceKobo" INTEGER NOT NULL DEFAULT 0,
    "content" TEXT,
    "fileId" TEXT,
    "coverId" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Book_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "BookPurchase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "paidKobo" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BookPurchase_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NewsPost" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "NewsCategory" NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "NewsPost_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AssistService_code_key" ON "AssistService"("code");
CREATE UNIQUE INDEX "AssistRequest_userId_clientRequestId_key" ON "AssistRequest"("userId", "clientRequestId");
CREATE INDEX "AssistRequest_status_createdAt_idx" ON "AssistRequest"("status", "createdAt");
CREATE INDEX "AssistRequest_userId_createdAt_idx" ON "AssistRequest"("userId", "createdAt");
CREATE UNIQUE INDEX "TeacherProfile_userId_key" ON "TeacherProfile"("userId");
CREATE INDEX "TeacherProfile_status_state_idx" ON "TeacherProfile"("status", "state");
CREATE INDEX "LessonRequest_studentId_createdAt_idx" ON "LessonRequest"("studentId", "createdAt");
CREATE INDEX "LessonRequest_teacherId_createdAt_idx" ON "LessonRequest"("teacherId", "createdAt");
CREATE INDEX "LessonRequest_status_createdAt_idx" ON "LessonRequest"("status", "createdAt");
CREATE INDEX "Book_published_category_idx" ON "Book"("published", "category");
CREATE UNIQUE INDEX "BookPurchase_userId_bookId_key" ON "BookPurchase"("userId", "bookId");
CREATE INDEX "NewsPost_published_publishedAt_idx" ON "NewsPost"("published", "publishedAt");

ALTER TABLE "AssistRequest" ADD CONSTRAINT "AssistRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AssistRequest" ADD CONSTRAINT "AssistRequest_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "AssistService"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "TeacherProfile" ADD CONSTRAINT "TeacherProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LessonRequest" ADD CONSTRAINT "LessonRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LessonRequest" ADD CONSTRAINT "LessonRequest_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "TeacherProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BookPurchase" ADD CONSTRAINT "BookPurchase_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BookPurchase" ADD CONSTRAINT "BookPurchase_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Keep private tables away from the Supabase public Data API (the API connects as the table owner and is unaffected).
ALTER TABLE "ServiceOrder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Wallet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WalletTransaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssistRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AssistService" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Book" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BookPurchase" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FileAsset" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "LessonRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NewsPost" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PlatformSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "TeacherProfile" ENABLE ROW LEVEL SECURITY;

-- Starter catalogue. Inactive until an administrator sets a price and switches each one on.
INSERT INTO "AssistService" ("id", "code", "title", "description", "sort") VALUES (gen_random_uuid()::text, 'neco-result', 'NECO result checking', 'We check your NECO result and send you the result printout.', 0);
INSERT INTO "AssistService" ("id", "code", "title", "description", "sort") VALUES (gen_random_uuid()::text, 'waec-result', 'WAEC result checking', 'We check your WAEC result and send you the result printout.', 1);
INSERT INTO "AssistService" ("id", "code", "title", "description", "sort") VALUES (gen_random_uuid()::text, 'nabteb-result', 'NABTEB result checking', 'We check your NABTEB result and send you the result printout.', 2);
INSERT INTO "AssistService" ("id", "code", "title", "description", "sort") VALUES (gen_random_uuid()::text, 'jamb-result', 'JAMB result checking', 'We help you check and print your JAMB result.', 3);
INSERT INTO "AssistService" ("id", "code", "title", "description", "sort") VALUES (gen_random_uuid()::text, 'admission-status', 'Admission status check', 'We help you check your admission status.', 4);
INSERT INTO "AssistService" ("id", "code", "title", "description", "sort") VALUES (gen_random_uuid()::text, 'school-application', 'School and scholarship applications', 'Get help completing an online application form.', 5);
