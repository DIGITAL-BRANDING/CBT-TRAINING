import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
const { default: worker } = await server.ssrLoadModule('/worker/index.ts');
const originalFetch = globalThis.fetch;
after(async () => { globalThis.fetch = originalFetch; await server.close(); });

test('Worker forwards API requests to the configured origin', async () => {
  let forwarded;
  globalThis.fetch = async request => { forwarded = request; return Response.json({ ok: true }); };
  const request = new Request('https://student.example/v1/sessions?mode=practice', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer test' }, body: '{"answer":"A"}'
  });
  const response = await worker.fetch(request, { API_ORIGIN: 'https://api.example', ASSETS: { fetch: () => { throw new Error('Unexpected asset request'); } } });
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(forwarded.url, 'https://api.example/v1/sessions?mode=practice');
  assert.equal(forwarded.method, 'POST');
  assert.equal(forwarded.headers.get('authorization'), 'Bearer test');
  assert.equal(await forwarded.text(), '{"answer":"A"}');
});
test('Worker serves assets and reports an unconfigured API origin', async () => {
  const assets = { fetch: async () => new Response('asset') };
  assert.equal(await (await worker.fetch(new Request('https://student.example/'), { ASSETS: assets })).text(), 'asset');
  assert.equal((await worker.fetch(new Request('https://student.example/v1/health'), { ASSETS: assets })).status, 503);
});
