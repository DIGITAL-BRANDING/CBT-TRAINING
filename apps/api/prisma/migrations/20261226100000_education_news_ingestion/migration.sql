CREATE TYPE "EducationNewsStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED', 'REJECTED');

CREATE TABLE "EducationNews" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" "NewsCategory" NOT NULL,
    "summary" TEXT NOT NULL,
    "sourceName" TEXT,
    "sourceUrl" TEXT,
    "externalGuid" TEXT,
    "contentHash" TEXT NOT NULL,
    "status" "EducationNewsStatus" NOT NULL DEFAULT 'DRAFT',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EducationNews_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EducationNews_slug_key" ON "EducationNews"("slug");
CREATE UNIQUE INDEX "EducationNews_externalGuid_key" ON "EducationNews"("externalGuid");
CREATE INDEX "EducationNews_status_publishedAt_idx" ON "EducationNews"("status", "publishedAt");
CREATE INDEX "EducationNews_category_idx" ON "EducationNews"("category");

-- Preserve old editorial items for staff review without copying their full bodies into the public feed.
INSERT INTO "EducationNews" (
    "id", "title", "slug", "category", "summary", "sourceName", "sourceUrl", "externalGuid",
    "contentHash", "status", "isVerified", "publishedAt", "expiresAt", "createdAt", "updatedAt"
)
SELECT
    gen_random_uuid()::text,
    old."title",
    left(trim(both '-' from regexp_replace(lower(old."title"), '[^a-z0-9]+', '-', 'g')), 110) || '-' || substring(md5(old."id") for 8),
    old."category",
    old."summary",
    old."sourceName",
    old."sourceUrl",
    'legacy-news:' || old."id",
    md5(old."title" || '|' || old."summary" || '|' || coalesce(old."sourceUrl", '')),
    CASE WHEN old."published" THEN 'PUBLISHED'::"EducationNewsStatus" ELSE 'DRAFT'::"EducationNewsStatus" END,
    old."published",
    old."publishedAt",
    NULL,
    old."createdAt",
    old."updatedAt"
FROM "NewsPost" old;

-- The Nest API uses its server-owned DATABASE_URL role; direct Supabase clients get no table access.
ALTER TABLE "EducationNews" ENABLE ROW LEVEL SECURITY;
