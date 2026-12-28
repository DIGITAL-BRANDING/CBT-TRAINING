# KINDNESS ONE

CBT (computer-based test) practice platform for **JAMB, WAEC and NECO**: exam engine, past questions, learning materials and a services hub. Targets: browser (PWA), Android (Capacitor) and Windows (Tauri/Electron).

## Repository layout

```
apps/
  web-demo/   Slice 1: offline JAMB exam-engine prototype (single HTML file, no build step)
  api/        NestJS + PostgreSQL backend
  web/        React student PWA with an IndexedDB answer queue
docs/         Architecture notes and the question import format
```

## Slice 2: what the API does

| Area | What is included |
|---|---|
| Auth | Register/login with email **or** phone (0803… is normalised to +234803…), JWT, roles `STUDENT` / `EDITOR` / `ADMIN`, rate limiting |
| Catalogue | `GET /v1/exam-bodies` (with subjects), `GET /v1/subjects/:id/topics` |
| Question bank | Filterable, paginated past questions (answers never exposed), `POST /questions/:id/check`, editor workflow DRAFT → PUBLISHED |
| **Bulk import** | `.csv` and `.xlsx` upload, row-level validation, dry-run by default, idempotent re-imports, audit log. See [docs/IMPORT_FORMAT.md](docs/IMPORT_FORMAT.md) |
| **Exam sessions** | Start a session (JAMB = 4 subjects, English compulsory), randomised question sets frozen per session, **batched idempotent answer sync** for offline devices, server-enforced deadline, scoring and review |
| Docs | Swagger UI at `/docs` |

### Design decisions worth knowing

- **Offline-safe sync.** Each answer carries `clientUpdatedAt`. The server keeps the newest edit per question, so replaying a queue (or sending a batch twice) never corrupts anything. `POST /sessions/:id/submit` can include a final batch of answers, so a device that was offline can sync and submit in one request.
- **Deadline is enforced on the server**, with a 60 s grace window for clock drift. Answers stamped after it are rejected, so a device clock cannot be used to extend the exam.
- **Correct answers never leave the server** until the exam is submitted (practice mode returns per-answer feedback instead).
- **Sessions freeze their question set** (`SessionQuestion`), so editing the bank later cannot change old results.
- **Imports are DRAFT by default**; an editor reviews, then publishes (or imports with `?publish=true`). Subjects are matched, never auto-created, so a typo cannot pollute the catalogue; topics are auto-created.
- **Scoring:** per-subject percentage (0–100), total is the sum (JAMB: out of 400).
- Exam shapes (durations, question counts) live in `apps/api/src/sessions/exam-rules.ts` and are **defaults to verify against each board's current rules**.

## Learning centre

Student help desk, teachers and paid lessons, books and novels, education news and admin-controlled pricing. See [docs/LEARNING_CENTRE.md](docs/LEARNING_CENTRE.md) for deployment steps and money rules.

## Admin panel

AdminJS dashboard at `/admin` on the API. Set `ADMIN_SESSION_SECRET` to turn it on. See [docs/ADMIN_PANEL.md](docs/ADMIN_PANEL.md).

## Database: Supabase

Production and staging use **Supabase** (managed PostgreSQL). The API talks to it through Prisma; see [docs/SUPABASE.md](docs/SUPABASE.md) for the connection strings, the required RLS step and the trade-offs. `docker-compose.yml` remains as an optional local database for offline development.

## Quick start

Requirements: Node 20+, and either a Supabase project or Docker (local PostgreSQL). For Supabase, put its two connection strings in `.env` (`DATABASE_URL`, `DIRECT_URL`) and skip the `docker compose` line.

```bash
docker compose up -d                    # PostgreSQL on :5432
cd apps/api
cp .env.example .env                    # set JWT_SECRET
npm install
npm run prisma:deploy                  # applies the committed migrations
npm run db:rls                          # Supabase only: lock the tables away from the public Data API
npm run db:seed                         # exam bodies, subjects, admin user, 20 sample JAMB questions
npm run start:dev                       # http://localhost:3000/v1  ·  Swagger: http://localhost:3000/docs
npm test                                # unit tests for the import validator
```

### Student PWA

```bash
cd apps/web
npm ci
npm run dev
```

The development client connects to `http://localhost:3000/v1`. Copy `apps/web/.env.example` to `apps/web/.env.local` to use another API URL. For a production build, run `npm test` and `npm run build` from `apps/web`.

The public landing page is at the root URL. The student dashboard is available at `/#/overview`.

Result services are at `/#/services` and the board workspace is at `/board`. See [Result services and staff workspace](docs/RESULT_SERVICES.md) for the current K-Tech integration status and import workflow.

The board also contains the portal content editor. See [Control panel](docs/CONTROL_PANEL.md) for draft previews and deployment of exported settings.

WAEC and NECO students can browse subjects by study area. See [Study areas](docs/STUDY_AREAS.md) for the catalogue migration, optional starter questions and deployment order.

The PWA stores downloaded sessions and queued answers in IndexedDB. It retries sync when the app is open and connectivity returns. Starting a session and signing in require a connection. Clearing browser storage removes locally queued work.

See [Cloudflare Pages deployment](docs/DEPLOY_CLOUDFLARE.md) and [Railway deployment](docs/DEPLOY_RAILWAY.md).

The Flutter Windows client foundation, supported OS baseline, toolchain requirements and staged implementation plan are documented in [Windows desktop plan](docs/WINDOWS_DESKTOP_PLAN.md).

### Super admin

`ADMIN` is the highest role. Set these in `apps/api/.env`:

```bash
SEED_ADMIN_EMAIL="you@yourdomain.com"
SEED_ADMIN_PASSWORD="a-long-password-of-your-own"
```

- **New database:** `npm run db:seed` creates the exam bodies, subjects, sample questions and this admin.
- **Create another admin, promote an account or reset a forgotten password:** `npm run admin:create`. It sets the role to `ADMIN` and replaces the password of that email.
- **Inside the production container** (no dev tools there): `node dist/scripts/create-admin.js`.

The default `admin@kindness.local` / `ChangeMe123!` is accepted only on a local database.

### Try it

```bash
BASE=http://localhost:3000/v1
TOKEN=$(curl -s $BASE/auth/login -H 'content-type: application/json' \
  -d '{"identifier":"admin@kindness.local","password":"ChangeMe123!"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).accessToken')

# dry-run an import (nothing is written)
curl -s -X POST "$BASE/admin/import/questions" -H "authorization: Bearer $TOKEN" \
  -F file=@apps/api/sample/jamb-sample-questions.csv

# start a short practice session
curl -s -X POST $BASE/sessions -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"exam":"JAMB","mode":"PRACTICE","subjects":["ENG","MTH","PHY","CHM"],"perSubject":5,"durationMinutes":10}'
```

## Verification and sample content

CI builds both applications and runs unit, migration and session integration tests. From `apps/api`, run `npm run build`, `npm run test:migrations` and `npm run test:integration` to exercise the session service against an isolated PostgreSQL simulator. Apply the migrations to your production database and verify a full HTTP session before launch. The included sample questions cover JAMB. Import published questions for the other boards and for any additional subjects you plan to offer.

## Roadmap

1. **Next:** e2e tests (supertest + a throwaway Postgres), refresh tokens + phone OTP, admin question editor endpoints (create/edit single question), materials and syllabus modules.
2. Extend the React PWA with learning materials and additional student tools.
3. Paystack/Flutterwave subscriptions, Services Hub guides, Android (Capacitor) and Windows (Tauri) shells, Centre Mode.

## Legal / content notes

- JAMB, WAEC and NECO expose no public APIs. The Services Hub should guide students and deep-link to the official portals, never collect portal passwords or scrape.
- Past questions and reading materials are copyrighted; load licensed or self-authored content. The 20 sample questions here are original.
- Student data is personal data under Nigeria's NDPA: plan consent, retention and deletion before launch.
"# CBT-TRAINING" 
