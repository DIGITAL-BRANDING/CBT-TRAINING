import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB } from 'fake-indexeddb';
import { createServer } from 'vite';

Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: false } });
globalThis.indexedDB = indexedDB;
globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
const storage = await server.ssrLoadModule('/src/storage.ts');
after(async () => { await server.close(); });

function session(id) {
  return {
    sessionId: id, exam: 'JAMB', mode: 'PRACTICE', startedAt: new Date().toISOString(),
    deadline: new Date(Date.now() + 3600000).toISOString(), durationSec: 3600,
    subjects: [{ code: 'ENG', name: 'English', questions: [{ id: 'q', position: 1, stem: 'Question', imageUrl: null, options: [{ label: 'A', text: 'First' }, { label: 'B', text: 'Second' }] }] }],
  };
}
function auth(id) { return { token: 'test-token', user: { id, name: 'Test student' } }; }
function json(data, status = 200) { return Response.json(data, { status }); }

test('offline edits coalesce and submission waits for successful sync', async () => {
  const user = auth('offline');
  navigator.onLine = false;
  await storage.saveSession(user.user.id, session('s1'));
  await storage.editAnswer(user.user.id, 's1', 'q', { optionLabel: 'A' });
  await storage.editAnswer(user.user.id, 's1', 'q', { optionLabel: 'B' });
  await storage.requestSubmit(user.user.id, 's1');
  assert.equal(await storage.queueCount(user.user.id), 1);
  assert.equal(await storage.syncQueue(user), null);
  assert.equal((await storage.getSession(user.user.id, 's1')).pendingSubmit, true);
  const calls = [];
  navigator.onLine = true;
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    if (String(url).endsWith('/answers')) return json({ accepted: 1, ignored: 0, rejected: [], feedback: [{ questionId: 'q', correct: true, correctLabel: 'B', explanation: 'Reason' }] });
    if (String(url).endsWith('/submit')) return json({ sessionId: 's1', status: 'SUBMITTED', totalScore: 100, maxScore: 100, subjects: [], review: [] });
    throw new Error('Unexpected request');
  };
  assert.equal(await storage.syncQueue(user), null);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].body.answers[0].optionLabel, 'B');
  assert.equal(await storage.queueCount(user.user.id), 0);
  const saved = await storage.getSession(user.user.id, 's1');
  assert.equal(saved.result.totalScore, 100);
  assert.equal(saved.pendingSubmit, false);
  assert.equal(saved.feedback.q.correct, true);
});

test('an edit made while a request is in flight remains queued', async () => {
  const user = auth('race');
  navigator.onLine = true;
  await storage.saveSession(user.user.id, session('s2'));
  await storage.editAnswer(user.user.id, 's2', 'q', { optionLabel: 'A' });
  let enter, finish;
  const entered = new Promise(resolve => { enter = resolve; });
  globalThis.fetch = async () => {
    enter();
    return new Promise(resolve => { finish = resolve; });
  };
  const syncing = storage.syncQueue(user);
  await entered;
  await storage.editAnswer(user.user.id, 's2', 'q', { optionLabel: 'B' });
  finish(json({ accepted: 1, ignored: 0, rejected: [], feedback: [] }));
  await syncing;
  assert.equal(await storage.queueCount(user.user.id), 1);
  assert.equal((await storage.getSession(user.user.id, 's2')).answers.q.optionLabel, 'B');
});

test('an expired sign-in leaves queued work intact', async () => {
  const user = auth('expired');
  await storage.saveSession(user.user.id, session('s3'));
  await storage.editAnswer(user.user.id, 's3', 'q', { optionLabel: 'A' });
  globalThis.fetch = async () => json({ message: 'Expired' }, 401);
  assert.match(await storage.syncQueue(user), /Sign in again/);
  assert.equal(await storage.queueCount(user.user.id), 1);
});
