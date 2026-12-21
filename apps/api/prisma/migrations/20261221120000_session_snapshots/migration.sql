ALTER TABLE "SessionQuestion" ADD COLUMN "snapshot" JSONB;

-- Existing sessions retain the current question content at migration time.
UPDATE "SessionQuestion" AS sq
SET "snapshot" = jsonb_build_object(
  'stem', q."stem",
  'imageUrl', q."imageUrl",
  'explanation', q."explanation",
  'options', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('label', o."label", 'text', o."text", 'isCorrect', o."isCorrect") ORDER BY o."label")
    FROM "Option" AS o WHERE o."questionId" = q."id"
  ), '[]'::jsonb)
)
FROM "Question" AS q
WHERE sq."questionId" = q."id";
