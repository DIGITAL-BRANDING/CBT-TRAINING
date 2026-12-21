import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { SessionsService } = require('../dist/sessions/sessions.service.js');

async function freePort() {
  const listener = createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()));
  return port;
}
test('a session keeps its original marking data through sync, replay and submission', { timeout: 90000 }, async () => {
  const db = new PGlite();
  let socket, prisma;
  try {
    const root = new URL('../prisma/migrations/', import.meta.url);
    const entries = (await readdir(root, { withFileTypes: true })).filter(e => e.isDirectory()).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) await db.exec(await readFile(new URL(entry.name + '/migration.sql', root), 'utf8'));
    const port = await freePort();
    socket = new PGLiteSocketServer({ db, host: '127.0.0.1', port });
    await socket.start();
    prisma = new PrismaClient({ datasources: { db: { url: 'postgresql://postgres@127.0.0.1:' + port + '/postgres?sslmode=disable&connection_limit=1' } } });
    const user = await prisma.user.create({ data: { name: 'Test student', passwordHash: 'fixture' } });
    const body = await prisma.examBody.create({ data: { code: 'JAMB', name: 'JAMB' } });
    const codes = ['ENG', 'MTH', 'PHY', 'CHM'];
    const questionIds = [];
    for (const code of codes) {
      const subject = await prisma.subject.create({ data: { examBodyId: body.id, code, name: code } });
      const question = await prisma.question.create({ data: {
        subjectId: subject.id, stem: 'Original ' + code, explanation: 'Original explanation',
        fingerprint: 'fixture-' + code, status: 'PUBLISHED',
        options: { create: [{ label: 'A', text: 'First', isCorrect: true }, { label: 'B', text: 'Second', isCorrect: false }] },
      } });
      questionIds.push(question.id);
    }
    const service = new SessionsService(prisma);
    const session = await service.start(user.id, { exam: 'JAMB', mode: 'PRACTICE', subjects: codes, perSubject: 1, durationMinutes: 10 });
    assert.equal(session.subjects.flatMap(s => s.questions).length, 4);
    assert.ok(!JSON.stringify(session).includes('isCorrect'));
    await prisma.question.update({ where: { id: questionIds[0] }, data: { stem: 'Edited stem', explanation: 'Edited explanation' } });
    await prisma.option.updateMany({ where: { questionId: questionIds[0] }, data: { isCorrect: false } });
    await prisma.option.updateMany({ where: { questionId: questionIds[0], label: 'B' }, data: { isCorrect: true } });
    const resumed = await service.resume(user.id, session.sessionId);
    assert.equal(resumed.subjects[0].questions[0].stem, 'Original ENG');
    const now = Date.now();
    const answers = questionIds.map(questionId => ({ questionId, optionLabel: 'A', clientUpdatedAt: new Date(now).toISOString() }));
    const sync = await service.syncAnswers(user.id, session.sessionId, answers);
    assert.equal(sync.accepted, 4);
    assert.ok(sync.feedback.every(f => f.correct));
    const replay = await service.syncAnswers(user.id, session.sessionId, answers);
    assert.equal(replay.ignored, 4);
    assert.equal(replay.feedback.length, 4);
    const result = await service.submit(user.id, session.sessionId, {});
    assert.equal(result.totalScore, 400);
    assert.equal(result.review.find(r => r.questionId === questionIds[0]).stem, 'Original ENG');
    assert.equal((await service.submit(user.id, session.sessionId, {})).totalScore, 400);
  } finally {
    if (prisma) await prisma.$disconnect();
    if (socket) await socket.stop();
    await db.close();
  }
});
