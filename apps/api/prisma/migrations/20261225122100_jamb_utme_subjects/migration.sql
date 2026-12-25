INSERT INTO "ExamBody" ("id", "code", "name")
VALUES (gen_random_uuid()::text, 'JAMB', 'Joint Admissions and Matriculation Board')
ON CONFLICT ("code") DO UPDATE SET "name" = EXCLUDED."name";

WITH jamb_subjects ("code", "name") AS (VALUES
  ('ENG', 'Use of English'),
  ('AGR', 'Agriculture'),
  ('ARA', 'Arabic'),
  ('VAS', 'Art (Fine Art)'),
  ('BIO', 'Biology'),
  ('CHM', 'Chemistry'),
  ('CRS', 'Christian Religious Studies'),
  ('COM', 'Commerce'),
  ('ECO', 'Economics'),
  ('FRE', 'French'),
  ('GEO', 'Geography'),
  ('GOV', 'Government'),
  ('HAU', 'Hausa'),
  ('HIS', 'History'),
  ('HOM', 'Home Economics'),
  ('IGB', 'Igbo'),
  ('IRS', 'Islamic Studies'),
  ('LIT', 'Literature in English'),
  ('MTH', 'Mathematics'),
  ('MUS', 'Music'),
  ('PHY', 'Physics'),
  ('ACC', 'Principles of Accounts'),
  ('YOR', 'Yoruba'),
  ('CMP', 'Computer Studies'),
  ('PHE', 'Physical and Health Education')
)
INSERT INTO "Subject" ("id", "examBodyId", "code", "name")
SELECT gen_random_uuid()::text, body."id", subject."code", subject."name"
FROM "ExamBody" body CROSS JOIN jamb_subjects subject
WHERE body."code" = 'JAMB'
ON CONFLICT ("examBodyId", "code") DO UPDATE SET "name" = EXCLUDED."name";
