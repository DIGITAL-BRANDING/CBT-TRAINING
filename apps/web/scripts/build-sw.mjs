import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(e => e.isDirectory() ? files(join(dir, e.name)) : join(dir, e.name)));
  return nested.flat();
}
const paths = (await files(root)).filter(p => !p.endsWith('sw.js') && !p.endsWith('_redirects') && !p.endsWith('_routes.json') && !p.endsWith('.assetsignore'));
const urlOf = path => '/' + relative(root, path).replaceAll('\\', '/');
// Study packs and board artwork are large. They are saved when used, not forced on every first visit.
const isLibrary = url => url.startsWith('/docs/') || url.startsWith('/images/');
const digest = async list => {
  const hash = createHash('sha256');
  for (const path of list) hash.update(await readFile(path));
  return hash.digest('hex').slice(0, 12);
};
const shell = paths.filter(p => !isLibrary(urlOf(p)));
const library = {};
for (const path of paths) if (isLibrary(urlOf(path))) library[urlOf(path)] = await digest([path]);
const version = await digest(shell);
const urls = shell.map(urlOf).map(p => p === '/index.html' ? '/' : p);
const worker = `
const CACHE = 'kindness-shell-${version}';
const FILES = ${JSON.stringify(urls)};
// Kept across releases; a file is downloaded again only when its content changes.
const LIBRARY_CACHE = 'kindness-library-v1';
const LIBRARY = ${JSON.stringify(library)};
const IMAGE_CACHE = 'kindness-question-images-v1';
const NAVIGATION_TIMEOUT = 4000;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('kindness-shell-') && k !== CACHE).map(k => caches.delete(k)))),
    caches.open(LIBRARY_CACHE).then(async cache => {
      for (const request of await cache.keys()) {
        const url = new URL(request.url);
        if (url.search !== '?v=' + LIBRARY[url.pathname]) await cache.delete(request);
      }
    })
  ]).then(() => self.clients.claim()));
});
self.addEventListener('push', event => {
  let payload;
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const title = typeof payload.title === 'string' ? payload.title : 'Kindness One';
  const href = typeof payload.href === 'string' && /^#\\/[a-z0-9/_-]*(?:\\?[a-z0-9=&_-]*)?$/i.test(payload.href) ? payload.href : '#/overview';
  event.waitUntil(Promise.all([
    self.registration.showNotification(title, { body: typeof payload.body === 'string' ? payload.body : 'A new update is available.',
      icon: '/icon-192.png', badge: '/icon-192.png', tag: 'kindness-' + (payload.id || 'update'), data: { href } }),
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => clients.forEach(client => client.postMessage({ type: 'kindness-push', id: payload.id })))
  ]));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destination = new URL(event.notification.data?.href || '/', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
    const existing = clients.find(client => client.url.startsWith(self.location.origin));
    if (existing) { await existing.navigate(destination); return existing.focus(); }
    return self.clients.openWindow(destination);
  }));
});
// ignoreVary: module scripts send an Origin header that the install request did not.
const fromShell = path => caches.open(CACHE).then(cache => cache.match(path, { ignoreVary: true }));
async function cacheFirst(cacheName, key, request) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(key, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  if (response.status === 200 || response.type === 'opaque') await cache.put(key, response.clone()).catch(() => {});
  return response;
}
// A weak signal can leave a request hanging for minutes, so fall back to the saved app after a few seconds.
async function page(request) {
  const network = fetch(request);
  let timer;
  const slow = new Promise(resolve => { timer = setTimeout(resolve, NAVIGATION_TIMEOUT); });
  try {
    const response = await Promise.race([network, slow]);
    if (response && response.status < 500) return response;
  } catch {} finally { clearTimeout(timer); }
  return (await fromShell('/')) || network;
}
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;
  const own = url.origin === self.location.origin;
  // Checked before navigation: the PDF reader's frame is a navigation and must get the PDF, not the app.
  if (own && LIBRARY[url.pathname]) {
    event.respondWith(cacheFirst(LIBRARY_CACHE, url.pathname + '?v=' + LIBRARY[url.pathname], event.request));
  } else if (own && FILES.includes(url.pathname) && url.pathname !== '/') {
    event.respondWith(fromShell(url.pathname).then(hit => hit || fetch(event.request)));
  } else if (event.request.destination === 'image') {
    event.respondWith(cacheFirst(IMAGE_CACHE, event.request, event.request));
  } else if (own && event.request.mode === 'navigate' && !url.pathname.startsWith('/v1/')) {
    event.respondWith(page(event.request));
  }
});
`;
await writeFile(join(root, 'sw.js'), worker);
console.log('Generated offline shell with ' + urls.length + ' files; ' + Object.keys(library).length + ' saved on demand.');
