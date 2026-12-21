# Using Supabase

Supabase is managed PostgreSQL plus extras. Kindness CBT uses it **as the database only**; the NestJS API stays the single gatekeeper.

## Setup

1. Create a project at supabase.com. Choose the region closest to your students and save the database password.
2. Project Settings > Database > Connection string. Copy two strings into `apps/api/.env`:
   - `DATABASE_URL`: pooled (port 6543), with `?pgbouncer=true&connection_limit=1`. Used by the running API.
   - `DIRECT_URL`: direct (port 5432). Used only by `prisma migrate`. If your machine or host has no IPv6, use the *session pooler* string (pooler host, port 5432) instead.
3. From `apps/api`: `npm install`, `npx prisma migrate dev --name init`, **`npm run db:rls`**, `npm run db:seed`, `npm run start:dev`.
4. In production run `npx prisma migrate deploy` (the Dockerfile already does) with the same two variables.

## Do not skip `db:rls`

Supabase publishes every `public` table through a REST API that the public anon key can call. Without Row Level Security, anyone who extracts that key from a client could read tables such as `User` and `Option` (which holds the correct answers). `supabase-rls.sql` turns RLS on with no policies, which blocks that path. The API is unaffected because it connects as the `postgres` role. Re-run it whenever you add a table.

## What we use, and what we deliberately don't (yet)

| Supabase feature | Decision |
|---|---|
| PostgreSQL | **Yes**: the system of record |
| Storage | **Planned**: reading-material PDFs, question images, videos (served via CDN) |
| Auth | **Not now.** The API has its own email/phone + JWT + roles. Supabase Auth could replace it later (it offers phone OTP), but that means rewriting the guards and moving users; decide before launch, not after |
| Realtime / client SDK | Not needed. Clients never query the database directly |

## Operational notes

- **Free projects pause after about a week of inactivity**; use a paid plan for production, and enable daily backups.
- The API needs the pooled URL because serverless/containers open many short connections. Keep `connection_limit=1` unless you size it deliberately.
- Keep the service-role key and database password out of clients and out of git.
- Exam-day spikes: watch connection counts and add read caching (Redis) for the catalogue and question pools before thousands of students start at once.
