import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import { createServer } from 'vite';

const store = new Map();
const network = { onLine: true };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: network });
globalThis.indexedDB = indexedDB;
globalThis.IDBKeyRange = IDBKeyRange;
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) };
globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
const api = await server.ssrLoadModule('/src/api.ts');
const cache = await server.ssrLoadModule('/src/offline-cache.ts');
after(async () => { await server.close(); });

const user = { id: 'u1', name: 'Test', email: null, phone: '+2348031234567', role: 'STUDENT' };
const answer = (data, status = 200) => async () => Response.json(data, { status });
const lost = async () => { throw new TypeError('Failed to fetch'); };

test('offline sign-in accepts every way of writing the same phone number', async () => {
  await api.rememberOfflineLogin('secret-password', user);
  network.onLine = false;
  for (const typed of ['08031234567', '0803 123 4567', '+2348031234567', '2348031234567']) {
    assert.equal((await api.signIn(typed, 'secret-password')).user.id, 'u1', typed);
  }
  await assert.rejects(api.signIn('08031234567', 'wrong-password'));
  network.onLine = true;
});

test('a server that is down falls back to offline sign-in, a wrong password does not', async () => {
  globalThis.fetch = answer({ message: 'Bad gateway' }, 502);
  assert.equal((await api.signIn('08031234567', 'secret-password')).offline, true);
  globalThis.fetch = answer({ message: 'Invalid credentials' }, 401);
  await assert.rejects(api.signIn('08031234567', 'secret-password'), /Invalid credentials/);
});

test('study data is served from the device when the server cannot be reached', async () => {
  globalThis.fetch = answer([{ id: 'n1' }]);
  await api.api('/news');
  await new Promise(resolve => setTimeout(resolve, 20));
  globalThis.fetch = lost;
  assert.deepEqual(await api.api('/news'), [{ id: 'n1' }]);
  await assert.rejects(api.api('/news?category=JAMB'), /not been saved/);
});

test('money and identity data are never saved, and personal data is per user', () => {
  for (const path of ['/wallet', '/student-services/orders', '/auth/me', '/admin/news', '/library/admin/books']) {
    assert.equal(cache.cacheKey(path, 'u1'), null, path);
  }
  assert.equal(cache.cacheKey('/library/mine'), null);
  assert.notEqual(cache.cacheKey('/library/mine', 'u1'), cache.cacheKey('/library/mine', 'u2'));
});

test('a failed token refresh only signs out when the server refuses the token', async () => {
  const signedIn = { token: 'old', refreshToken: 'r', user };
  for (const [status, kept] of [[503, true], [429, true], [401, false]]) {
    api.writeAuth(signedIn);
    globalThis.fetch = async url => Response.json({ message: 'no' }, { status: String(url).endsWith('/auth/refresh') ? status : 401 });
    await assert.rejects(api.api('/wallet', { token: 'old' }));
    assert.equal(!!api.readAuth(), kept, 'refresh answered ' + status);
  }
});
