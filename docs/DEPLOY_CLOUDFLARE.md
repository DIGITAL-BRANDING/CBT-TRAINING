# Deploy the student PWA to Cloudflare

## Build locally

Run these commands from the repository root with Node.js 22.19 or newer.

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

The service worker is generated during the production build. It saves the app itself on the first visit; study packs and board artwork are saved when first used (the Science Class page can save all its packs at once). IndexedDB stores downloaded sessions, queued answers and a copy of read-only study data (news, book list, books already opened, question bank pages already viewed, help and lesson requests). Wallet, service orders, identity checks and staff pages are never copied.

Offline, students can continue a session already started, submit it for later sync and read what they have opened before. Starting a new session, payments and services need a connection. Offline sign-in works after one online sign-in on the same device with "Remember this device" ticked. The browser must reopen the app to retry a sync if it was closed while offline. If browser storage is cleared, unsynced work is lost.

An optional build-time `VITE_API_URL` overrides the same-origin API path. Leave it unset when using the Pages Function or Worker.

## Cloudflare Workers Builds

The project also includes a Worker and `apps/web/wrangler.jsonc` for a Workers Builds deployment. This configuration serves the Vite output and forwards `/v1/*` to Railway.

In the `cbt-training` Worker’s build settings, use `apps/web` as the root directory and `npm run build` as the build command. Use `npm run deploy` as the deploy command. The Worker name in `wrangler.jsonc` must match the Worker you deploy. The build needs Node.js 22.19 or newer. If necessary, set `NODE_VERSION` in the build variables.

Set `API_ORIGIN` in the Worker’s runtime **Settings → Variables and Secrets** to the Railway service origin, such as `https://your-service.up.railway.app`. Do not append `/v1`. Leave `VITE_API_URL` unset.

After deploying, open the Worker URL and check `/v1/health` and `/v1/exam-bodies`.

Cloudflare references are available in the [Workers build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [Pages build configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/) and [Functions routing](https://developers.cloudflare.com/pages/functions/routing/) guides.

## Railway

Deploy `apps/api` as the Railway service root. The existing Dockerfile and `railway.json` run the committed migrations and expose `/v1/health`. Configure the database and application variables described in [DEPLOY_RAILWAY.md](DEPLOY_RAILWAY.md). Seed the database separately when you need the initial catalogue and sample questions.
