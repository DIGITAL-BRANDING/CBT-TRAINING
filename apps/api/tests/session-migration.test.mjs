import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = name => readFile(new URL('../prisma/migrations/' + name + '/migration.sql', import.meta.url), 'utf8');

test('the session snapshot migration backfills question content and marking data', async () => {
  const db = new PGlite();
  try {
    await db.exec(await migration('20261221102539_init'));
    await db.exec(`
      INSERT INTO "User" ("id", "name", "passwordHash") VALUES ('u', 'Student', 'fixture');
      INSERT INTO "ExamBody" ("id", "code", "name") VALUES ('e', 'JAMB', 'JAMB');
      INSERT INTO "Subject" ("id", "examBodyId", "code", "name") VALUES ('s', 'e', 'ENG', 'English');
      INSERT INTO "Question" ("id", "subjectId", "stem", "explanation", "fingerprint", "updatedAt")
        VALUES ('q', 's', 'Original stem', 'Original explanation', 'fingerprint', CURRENT_TIMESTAMP);
      INSERT INTO "Option" ("id", "questionId", "label", "text", "isCorrect")
        VALUES ('a', 'q', 'A', 'First', true), ('b', 'q', 'B', 'Second', false);
      INSERT INTO "ExamSession" ("id", "userId", "examBodyId", "mode", "durationSec", "totalQuestions")
        VALUES ('session', 'u', 'e', 'EXAM', 60, 1);
      INSERT INTO "SessionQuestion" ("id", "sessionId", "questionId", "subjectId", "position")
        VALUES ('sq', 'session', 'q', 's', 1);
    `);
    await db.exec(await migration('20261221120000_session_snapshots'));
    await db.exec(`UPDATE "Question" SET "stem" = 'Edited stem' WHERE "id" = 'q';
      UPDATE "Option" SET "isCorrect" = false WHERE "id" = 'a';`);
    const result = await db.query('SELECT "snapshot" FROM "SessionQuestion" WHERE "id" = $1', ['sq']);
    assert.deepEqual(result.rows[0].snapshot, {
      stem: 'Original stem', imageUrl: null, explanation: 'Original explanation',
      options: [{ label: 'A', text: 'First', isCorrect: true }, { label: 'B', text: 'Second', isCorrect: false }],
    });
  } finally { await db.close(); }
});

test('study areas classify existing WAEC and NECO subjects without replacing their IDs', async () => {
  const db = new PGlite();
  try {
    await db.exec(await migration('20261221102539_init'));
    await db.exec(await migration('20261221120000_session_snapshots'));
    await db.exec(`
      INSERT INTO "ExamBody" ("id", "code", "name") VALUES ('waec', 'WAEC', 'Existing WAEC'), ('jamb', 'JAMB', 'JAMB');
      INSERT INTO "Subject" ("id", "examBodyId", "code", "name") VALUES
        ('physics', 'waec', 'PHY', 'Physics'), ('custom', 'waec', 'CUSTOM', 'Custom subject'), ('jamb-phy', 'jamb', 'PHY', 'Physics');
    `);
    await db.exec(await migration('20261221140000_study_tracks'));
    const result = await db.query(`SELECT s."id", s."code", s."tracks"::text AS tracks, b."code" AS board
      FROM "Subject" s JOIN "ExamBody" b ON b."id" = s."examBodyId"`);
    const row = (board, code) => result.rows.find(r => r.board === board && r.code === code);
    assert.equal(row('WAEC', 'PHY').id, 'physics');
    assert.equal(row('WAEC', 'PHY').tracks, '{SCIENCE}');
    assert.equal(row('WAEC', 'CUSTOM').tracks, '{}');
    assert.equal(row('JAMB', 'PHY').tracks, '{}');
    assert.equal(row('NECO', 'ACC').tracks, '{COMMERCE}');
    assert.equal(row('WAEC', 'TDR').tracks, '{SCIENCE,TECHNICAL}');
    assert.equal(row('NECO', 'ENG').tracks, '{GENERAL}');
    assert.match(row('NECO', 'ENG').id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  } finally { await db.close(); }
});
