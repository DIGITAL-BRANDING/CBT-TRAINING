# Deploying the API to Railway

The database stays on Supabase; Railway runs only the NestJS API (from `apps/api/Dockerfile`).

## Before you deploy
1. Commit `apps/api/prisma/migrations/` (created by `prisma migrate dev`) and `apps/api/package-lock.json`. The container runs `prisma migrate deploy` on start and `npm ci` needs the lockfile. Never commit `.env`.
2. For production use a **fresh Supabase project in a European region**, created with a strong admin password: set `SEED_ADMIN_PASSWORD` before running `migrate`, `db:rls` and `db:seed` against it. (The API has no change-password endpoint yet; to change it later, update `SEED_ADMIN_PASSWORD` and run `npm run admin:create`.)
3. Generate a new `JWT_SECRET` for production.

## Railway steps
1. New Project > Deploy from GitHub repo.
2. Service > Settings > **Root Directory**: `apps/api` (`railway.json` then selects the Dockerfile and the `/v1/health` check).
3. Service > Settings > Scale > **Regions**: EU West (Amsterdam), set before the first deploy.
4. Service > Variables:
   - `DATABASE_URL` (Supabase pooled, port 6543, `?pgbouncer=true&connection_limit=1`)
   - `DIRECT_URL` (Supabase direct or session pooler, port 5432)
   - `JWT_SECRET`
   - `NODE_ENV=production`
   - `CORS_ORIGINS` (your web app origins, comma-separated)
   - `KTECH_API_KEY` (K-Tech partner API key)
   - `KTECH_JAMB_PRICES` (JSON map of JAMB service keys to your student price in naira; configure agreed rates before enabling paid JAMB requests)
   - `ALOC_API_KEY` and optional `ALOC_API_BASE_URL=https://dev.aloc.com.ng/api/v1` (ALOC question-content integration; keep the key on Railway)
   - `KATPAY_API_KEY`, `KATPAY_SECRET_KEY`, `KATPAY_MERCHANT_ID`
   - `KATPAY_CALLBACK_URL=https://<domain>/v1/wallet/katpay/callback`
   - `AUTH_VERIFICATION_DEBUG=false` (keep this disabled in production; contact-code delivery needs an approved email/SMS provider)
   - Optional `ENABLE_DOCS=true` to expose `/docs`
   - Do not set `PORT`; Railway provides it.
5. Settings > Networking > Generate Domain. Check `https://<domain>/v1/health`, then `/v1/exam-bodies`.
KatPay wallet behavior and limitations are documented in [KATPAY_WALLET.md](./KATPAY_WALLET.md).
