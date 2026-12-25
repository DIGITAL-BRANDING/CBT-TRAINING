-- Professional teacher onboarding fields. Existing profiles remain valid and can be completed later.
ALTER TABLE "TeacherProfile"
  ADD COLUMN "teacherType" TEXT NOT NULL DEFAULT 'WESTERN',
  ADD COLUMN "teachingTrack" TEXT,
  ADD COLUMN "islamicSubjects" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "yearsExperience" INTEGER,
  ADD COLUMN "institution" TEXT,
  ADD COLUMN "teachingLanguages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "whatsapp" TEXT,
  ADD COLUMN "availableDays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "availability" JSONB;
