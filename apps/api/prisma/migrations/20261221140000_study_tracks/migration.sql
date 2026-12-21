-- Study areas are browsing aids. A subject may belong to several areas.
CREATE TYPE "StudyTrack" AS ENUM ('GENERAL', 'SCIENCE', 'ARTS', 'COMMERCE', 'TECHNICAL', 'VOCATIONAL');
ALTER TABLE "Subject" ADD COLUMN "tracks" "StudyTrack"[] NOT NULL DEFAULT ARRAY[]::"StudyTrack"[];

-- Keep existing exam bodies, subject IDs, questions and sessions intact.
INSERT INTO "ExamBody" ("id", "code", "name") VALUES
  (gen_random_uuid()::text, 'WAEC', 'West African Examinations Council'),
  (gen_random_uuid()::text, 'NECO', 'National Examinations Council')
ON CONFLICT ("code") DO NOTHING;

WITH catalog (code, name, tracks) AS (VALUES
  ('ENG', 'English Language', ARRAY['GENERAL']),
  ('MTH', 'General Mathematics', ARRAY['GENERAL']),
  ('CIV', 'Civic Education', ARRAY['GENERAL']),
  ('PHY', 'Physics', ARRAY['SCIENCE']),
  ('CHM', 'Chemistry', ARRAY['SCIENCE']),
  ('BIO', 'Biology', ARRAY['SCIENCE']),
  ('AGR', 'Agricultural Science', ARRAY['SCIENCE']),
  ('FMT', 'Further Mathematics', ARRAY['SCIENCE']),
  ('GEO', 'Geography', ARRAY['SCIENCE']),
  ('PHE', 'Physical Education', ARRAY['SCIENCE']),
  ('HLT', 'Health Education', ARRAY['SCIENCE']),
  ('FNS', 'Foods and Nutrition', ARRAY['SCIENCE', 'VOCATIONAL']),
  ('TDR', 'Technical Drawing', ARRAY['SCIENCE', 'TECHNICAL']),
  ('CMP', 'Computer Studies', ARRAY['SCIENCE', 'TECHNICAL']),
  ('GOV', 'Government', ARRAY['ARTS']),
  ('LIT', 'Literature in English', ARRAY['ARTS']),
  ('HIS', 'Nigerian History', ARRAY['ARTS']),
  ('CRS', 'Christian Religious Studies', ARRAY['ARTS']),
  ('IRS', 'Islamic Studies', ARRAY['ARTS']),
  ('HAU', 'Hausa', ARRAY['ARTS']),
  ('YOR', 'Yoruba', ARRAY['ARTS']),
  ('IGB', 'Igbo', ARRAY['ARTS']),
  ('FRE', 'French', ARRAY['ARTS']),
  ('ARA', 'Arabic', ARRAY['ARTS']),
  ('VAS', 'Visual Arts', ARRAY['ARTS']),
  ('MUS', 'Music', ARRAY['ARTS']),
  ('HOM', 'Home Management', ARRAY['ARTS', 'VOCATIONAL']),
  ('CAT', 'Catering Craft', ARRAY['ARTS', 'VOCATIONAL']),
  ('ECO', 'Economics', ARRAY['COMMERCE']),
  ('COM', 'Commerce', ARRAY['COMMERCE']),
  ('ACC', 'Financial Accounting', ARRAY['COMMERCE']),
  ('MKT', 'Marketing', ARRAY['COMMERCE']),
  ('EIM', 'Electrical Installation and Maintenance', ARRAY['TECHNICAL']),
  ('BLD', 'Building Construction', ARRAY['TECHNICAL']),
  ('MWT', 'Metalwork', ARRAY['TECHNICAL']),
  ('WWD', 'Woodwork', ARRAY['TECHNICAL']),
  ('AUT', 'Auto Mechanics', ARRAY['TECHNICAL']),
  ('SPV', 'Solar Photovoltaic Installation and Maintenance', ARRAY['VOCATIONAL']),
  ('FGM', 'Fashion Design and Garment Making', ARRAY['VOCATIONAL']),
  ('LVS', 'Livestock Farming', ARRAY['VOCATIONAL']),
  ('BCO', 'Beauty and Cosmetology', ARRAY['VOCATIONAL']),
  ('CHR', 'Computer Hardware and GSM Repairs', ARRAY['VOCATIONAL', 'TECHNICAL']),
  ('HCP', 'Horticulture and Crop Production', ARRAY['VOCATIONAL'])
)
INSERT INTO "Subject" ("id", "examBodyId", "code", "name", "tracks")
SELECT gen_random_uuid()::text, b."id", c.code, c.name, c.tracks::"StudyTrack"[]
FROM "ExamBody" b CROSS JOIN catalog c
WHERE b."code" IN ('WAEC', 'NECO')
  -- The additional technical subjects are drawn from NECO's technical offerings.
  -- Classify them for WAEC too if the catalogue already contains them.
  AND (b."code" = 'NECO' OR c.code NOT IN ('CMP', 'EIM', 'BLD', 'MWT', 'WWD', 'AUT')
    OR EXISTS (SELECT 1 FROM "Subject" existing WHERE existing."examBodyId" = b."id" AND existing."code" = c.code))
ON CONFLICT ("examBodyId", "code") DO UPDATE SET "tracks" = EXCLUDED."tracks";
