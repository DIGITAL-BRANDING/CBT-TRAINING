# Deploy the student PWA to Cloudflare Pages

## Build locally

Run these commands from the repository root with Node.js 20 or newer.

```bash
cd apps/web
npm ci
npm run dev
```

The development client uses `http://localhost:3000/v1`. To point it at a different API, copy `.env.example` to `.env.local` and set `VITE_API_URL` to the full API base URL including `/v1`.

## Cloudflare Pages

1. Connect this repository to a Pages project.
2. Set the root directory to `apps/web`.
3. Set the build command to `npm ci && npm run build` and the output directory to `dist`.
4. Add the Pages environment variable `API_ORIGIN` with the Railway public service origin, for example `https://your-service.up.railway.app`. Do not append `/v1`.
5. Deploy. The Pages Function forwards `/v1/*` requests to that origin. The production client uses the same-origin `/v1` path by default.
6. Open the Pages URL, sign in, start a session and verify that an answer syncs. After the first successful load, test an active session with the browser offline, then reconnect.

The service worker is generated during the production build. It caches the app shell and static assets after the first visit. IndexedDB stores downloaded sessions and queued answers on the device. Question illustrations are cached when available. New sessions and sign-in require a connection. The browser must reopen the app to retry if it was closed while offline. If browser storage is cleared, unsynced work is lost.

An optional build-time `VITE_API_URL` overrides the same-origin API path. Leave it unset when using the Pages Function.

Cloudflare references are available in the [build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) and [Functions routing](https://developers.cloudflare.com/pages/functions/routing/) guides.

## Railway

Deploy `apps/api` as the Railway service root. The existing Dockerfile and `railway.json` run the committed migrations and expose `/v1/health`. Configure the database and application variables described in [DEPLOY_RAILWAY.md](DEPLOY_RAILWAY.md). Seed the database separately when you need the initial catalogue and sample questions.
