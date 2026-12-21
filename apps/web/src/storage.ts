import { api, ApiError, messageOf } from './api';
import { batches, nextUpdatedAt, sameEdit } from './queue-utils';
import { cacheQuestionImages } from './media';
import type { Answer, AuthState, Feedback, QueueItem, Result, SavedSession, Session } from './types';

const DB_NAME = 'kindness-student-v1';
let opening: Promise<IDBDatabase> | undefined;
function database(): Promise<IDBDatabase> {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore('sessions', { keyPath: 'key' });
      db.createObjectStore('outbox', { keyPath: 'key' });
      db.createObjectStore('meta');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { opening = undefined; reject(request.error); };
  });
  return opening;
}
function req<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function transaction<T>(stores: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>): Promise<T> {
  const db = await database();
  const tx = db.transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Local storage transaction was cancelled.'));
  });
  try { const value = await work(tx); await done; return value; }
  catch (error) { await done.catch(() => {}); throw error; }
}
const sessionKey = (userId: string, id: string) => userId + ':' + id;
const queueKey = (userId: string, id: string, questionId: string) => sessionKey(userId, id) + ':' + questionId;
function changed() { window.dispatchEvent(new Event('kindness-storage')); }
export async function metaGet<T>(key: string): Promise<T | undefined> {
  return transaction(['meta'], 'readonly', tx => req(tx.objectStore('meta').get(key)));
}
export async function metaPut(key: string, value: unknown) {
  await transaction(['meta'], 'readwrite', async tx => { await req(tx.objectStore('meta').put(value, key)); });
}
export async function getSession(userId: string, id: string): Promise<SavedSession | undefined> {
  return transaction(['sessions'], 'readonly', tx => req(tx.objectStore('sessions').get(sessionKey(userId, id))));
}
export async function listSessions(userId: string): Promise<SavedSession[]> {
  const all: SavedSession[] = await transaction(['sessions'], 'readonly', tx => req(tx.objectStore('sessions').getAll()));
  return all.filter(s => s.userId === userId).sort((a, b) => Date.parse(b.session.startedAt) - Date.parse(a.session.startedAt));
}
export async function saveSession(userId: string, session: Session, answers: Answer[] = []) {
  const key = sessionKey(userId, session.sessionId);
  await transaction(['sessions'], 'readwrite', async tx => {
    const store = tx.objectStore('sessions');
    const previous: SavedSession | undefined = await req(store.get(key));
    if (!previous) await req(store.put({ key, userId, session, answers: Object.fromEntries(answers.map(a => [a.questionId, a])), feedback: {}, pendingSubmit: false } satisfies SavedSession));
  });
  changed();
  void cacheQuestionImages(session).catch(() => {});
}
export async function editAnswer(userId: string, id: string, questionId: string, patch: Partial<Pick<Answer, 'optionLabel' | 'flagged'>>) {
  await transaction(['sessions', 'outbox'], 'readwrite', async tx => {
    const sessions = tx.objectStore('sessions'), outbox = tx.objectStore('outbox');
    const saved: SavedSession | undefined = await req(sessions.get(sessionKey(userId, id)));
    if (!saved || saved.pendingSubmit || saved.result) throw new Error('This session is no longer editable.');
    if (Date.now() >= Date.parse(saved.session.deadline)) throw new Error('The session time has ended.');
    const old = saved.answers[questionId];
    const answer: Answer = { questionId, optionLabel: old?.optionLabel ?? null, flagged: old?.flagged ?? false, ...patch, clientUpdatedAt: nextUpdatedAt(Date.now(), old?.clientUpdatedAt) };
    saved.answers[questionId] = answer;
    delete saved.feedback[questionId];
    await req(sessions.put(saved));
    await req(outbox.put({ key: queueKey(userId, id, questionId), userId, sessionId: id, answer } satisfies QueueItem));
  });
  changed();
}
export async function requestSubmit(userId: string, id: string) {
  await transaction(['sessions'], 'readwrite', async tx => {
    const store = tx.objectStore('sessions');
    const saved: SavedSession | undefined = await req(store.get(sessionKey(userId, id)));
    if (saved && !saved.result) { saved.pendingSubmit = true; await req(store.put(saved)); }
  });
  changed();
}
export async function storeResult(userId: string, id: string, result: Result, warning?: string) {
  await transaction(['sessions', 'outbox'], 'readwrite', async tx => {
    const sessions = tx.objectStore('sessions'), outbox = tx.objectStore('outbox');
    const saved: SavedSession | undefined = await req(sessions.get(sessionKey(userId, id)));
    if (saved) { saved.result = result; saved.pendingSubmit = false; saved.syncError = warning; await req(sessions.put(saved)); }
    const all: QueueItem[] = await req(outbox.getAll());
    for (const item of all) if (item.userId === userId && item.sessionId === id) await req(outbox.delete(item.key));
  });
  changed();
}
async function queueFor(userId: string): Promise<QueueItem[]> {
  const all: QueueItem[] = await transaction(['outbox'], 'readonly', tx => req(tx.objectStore('outbox').getAll()));
  return all.filter(x => x.userId === userId);
}
export async function queueCount(userId: string) { return (await queueFor(userId)).length; }
async function acknowledge(items: QueueItem[], feedback: Feedback[], rejected: { questionId: string; reason: string }[]) {
  await transaction(['sessions', 'outbox'], 'readwrite', async tx => {
    const sessions = tx.objectStore('sessions'), outbox = tx.objectStore('outbox');
    const saved: SavedSession | undefined = await req(sessions.get(sessionKey(items[0].userId, items[0].sessionId)));
    for (const item of items) {
      const current: QueueItem | undefined = await req(outbox.get(item.key));
      if (!sameEdit(current?.answer, item.answer)) continue;
      await req(outbox.delete(item.key));
      const problem = rejected.find(r => r.questionId === item.answer.questionId);
      if (saved && problem) saved.syncError = 'An answer could not be saved (' + problem.reason.replaceAll('_', ' ') + '). The result uses the last server-saved answer.';
      const reply = feedback.find(f => f.questionId === item.answer.questionId);
      if (saved && reply) saved.feedback[item.answer.questionId] = reply;
    }
    if (saved) await req(sessions.put(saved));
  });
  changed();
}
let syncing: Promise<string | null> | null = null;
async function drain(auth: AuthState): Promise<string | null> {
  if (!navigator.onLine) return null;
  try {
    const queue = await queueFor(auth.user.id);
    const ids = [...new Set(queue.map(q => q.sessionId))];
    for (const id of ids) {
      const group = queue.filter(q => q.sessionId === id);
      try {
        for (const batch of batches(group)) {
          const response = await api<{ feedback: Feedback[]; rejected: { questionId: string; reason: string }[] }>('/sessions/' + id + '/answers', {
            token: auth.token, method: 'PUT', body: { answers: batch.map(q => q.answer) }
          });
          await acknowledge(batch, response.feedback, response.rejected);
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) {
          const result = await api<Result>('/sessions/' + id + '/result', { token: auth.token });
          await storeResult(auth.user.id, id, result, 'This session was submitted on another device. Unsynced answers were not included.');
        } else throw error;
      }
    }
    const remaining = await queueFor(auth.user.id);
    for (const saved of await listSessions(auth.user.id)) {
      if (!saved.pendingSubmit || saved.result || remaining.some(q => q.sessionId === saved.session.sessionId)) continue;
      const result = await api<Result>('/sessions/' + saved.session.sessionId + '/submit', { token: auth.token, method: 'POST', body: {} });
      await storeResult(auth.user.id, saved.session.sessionId, result, saved.syncError);
    }
    return null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return 'Your sign-in has expired. Sign in again to sync your work.';
    return 'Sync is waiting. ' + messageOf(error);
  }
}
export function syncQueue(auth: AuthState): Promise<string | null> {
  if (syncing) return syncing;
  const run = () => drain(auth);
  const promise = (async (): Promise<string | null> => {
    if (navigator.locks) {
      return await navigator.locks.request('kindness-sync-' + auth.user.id, { ifAvailable: true }, lock => lock ? run() : Promise.resolve(null));
    }
    return await run();
  })();
  const current = promise.finally(() => { syncing = null; });
  syncing = current;
  return current;
}
