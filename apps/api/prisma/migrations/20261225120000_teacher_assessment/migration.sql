CREATE TYPE "TeacherAssessmentStatus" AS ENUM ('PENDING', 'APPROVED', 'REVISION_REQUIRED');

CREATE TABLE "TeacherAssessment" (
    "id" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "level" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "learningGoals" TEXT NOT NULL,
    "lessonPlan" TEXT NOT NULL,
    "evaluationPlan" TEXT NOT NULL,
    "inclusionPlan" TEXT NOT NULL,
    "status" "TeacherAssessmentStatus" NOT NULL DEFAULT 'PENDING',
    "adminNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeacherAssessment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TeacherAssessment_profileId_createdAt_idx" ON "TeacherAssessment"("profileId", "createdAt");
CREATE INDEX "TeacherAssessment_status_createdAt_idx" ON "TeacherAssessment"("status", "createdAt");

ALTER TABLE "TeacherAssessment"
  ADD CONSTRAINT "TeacherAssessment_profileId_fkey"
  FOREIGN KEY ("profileId") REFERENCES "TeacherProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
