# Learning centre

| Feature | Student page | Staff (`/board`) | Who can manage |
|---|---|---|---|
| Student help desk (result checking, applications) | `#/help` | Help requests | Admin and editor handle requests; admin sets services and prices |
| Teachers and extra lessons | `#/teachers` | Teachers | Admin only |
| Books & novels | `#/library` | Library | Admin and editor |
| Education news | `#/news` | Education news | Admin and editor |
| In-app notifications | Bell and popup in signed-in workspaces | System updates | Admin and editor |
| Profit and pricing | — | Profit & pricing | Admin only |

## Deploying

1. **Back up the database first.**
2. Deploy the API, then run `npm run prisma:deploy` from `apps/api`. The migrations add the learning-centre tables, education news draft queue, and `20261227100000_in_app_notifications` notification inbox/read state.
3. Deploy the web app.
4. In `/board`, set **Profit & pricing**, then give each help service a price and switch it on. They start switched off.

## Education news ingestion and review

The worker accepts only configured RSS/Atom URLs from `NEWS_SOURCES_JSON`. It does not crawl JAMB, WAEC or NECO portals, does not collect credentials, and does not save full feed article bodies. Its short English summary is generated from the headline and links readers to the original source. Every new item is inserted as `DRAFT` with `isVerified=false`; the worker never publishes or overwrites an existing item. A duplicate `externalGuid` is skipped; when a feed has no GUID, the worker uses SHA-256 of `sourceName|title|sourceUrl`.

Example Railway variables:

```text
DATABASE_URL=<Railway PostgreSQL pooled connection string>
DIRECT_URL=<Railway PostgreSQL direct connection string>
NEWS_SOURCES_JSON=[{"name":"Curated education RSS","url":"https://example.edu.ng/feed.xml","category":"GENERAL","expiresInDays":30}]
NEWS_INGEST_TOKEN=<random secret with at least 32 characters>
```

Allowed categories are `JAMB`, `WAEC`, `NECO`, `ADMISSION`, `SCHOLARSHIP` and `GENERAL`. `expiresInDays` is optional (default 30, maximum 365) and starts when the item is imported, not on the older RSS publication date. Set a separate high-entropy `NEWS_INGEST_TOKEN` only when an authenticated upstream needs `POST /v1/news/intake`; send it as `x-news-ingest-token`. The intake creates a draft too. Do not put tokens in feed URLs or log payloads.

For Railway, create a Cron service from the same repository with root directory `apps/api`, the same database variables and the desired schedule. Build it with `npm run prisma:generate && npm run build`, then use `npm run news:worker` as its start command. The worker has a 15-second request timeout, up to three attempts per source, DNS/IP checks, redirect checks, a 2 MB feed limit and per-source error isolation.

Verification commands (run from `apps/api`):

```text
npm run prisma:generate
npm run prisma:deploy
npm run build
npm test -- --runInBand
npm run news:worker -- --dry-run
npm run news:worker
```

Review drafts in `/admin` under **Content → Education News** or `/board` under **Education news**. `EDITOR` and `ADMIN` may edit, publish, archive or reject them. Publishing marks the item verified; public `GET /v1/news` only returns verified `PUBLISHED` items whose `expiresAt` is in the future or unset. Drafts imported by the older expiry logic that expired before import receive a 30-day publication window when a staff member approves them; other expired drafts still need their expiry extended before publishing.

## In-app updates

In `/admin`, use **System updates** to publish an announcement with a title, message, type and in-app destination. Signed-in users see a notification badge and inbox, and get one popup for each new announcement while their app is active. The inbox checks for new items every 30 seconds and stores read state per user. Publishing education news, books and immediately published question imports also creates an announcement automatically. Draft content does not notify students until it is published.

## How money moves

All amounts are in kobo and every payment comes from the student's wallet.

- **Help requests:** held on submission, finalised when staff mark the request completed, refunded when rejected.
- **Lessons:** student requests, teacher accepts, student pays (held). The student confirms and the teacher's wallet is credited minus commission. The teacher can refund. The student can report a problem, and an admin then pays or refunds. If a student never confirms, an admin can release the payment.
- **Books:** charged once per book per student.
- **Airtime, data and result PINs:** the admin markup is added to the supplier price. With no markup set, prices are unchanged.

## Safety and content rules

- A teacher appears only after an admin approves the profile and an uploaded ID or certificate. Editing the profile sends it back for review.
- Phone numbers are shared only after a lesson is paid. Under-18 requests require a guardian's name, phone and consent. Age is self-declared, so admins should still vet teachers carefully.
- Help requests never ask for portal passwords.
- Upload only books you wrote, are licensed to sell, or are free to share.

## Offline study and alerts

- Open the app online once to save its shell and the latest 100 published news summaries. The news page supports local search and category filters while offline. Links to the original publishers still need internet.
- In CBT Practice, choose the exam, subjects, year and settings, then select **Prepare offline practice**. Saved sets are available through **Start saved practice** on the same device. You can remove a saved set when it is no longer needed. Question images are saved when available.
- Practice feedback and results are calculated on the device immediately. Results for sessions started online are confirmed with the server after reconnection. A practice started from a prepared offline set stays on the device.
- The notification bell checks for updates every 30 seconds while the app is open. Allow browser notifications when prompted for system alerts in a background tab. In-app popups work without that permission. Alerts when the app is fully closed require a push service, which is not configured here.
- Wallet transfers, purchases and provider verification require a connection. They cannot be completed from saved study data.

## Limits

- Files (up to 15 MB) are stored in the database. A large library will need object storage (for example Supabase Storage).
- Buyers can download a book's PDF; there is no copy protection.
- There are no email or SMS notifications yet; staff and users check the pages.
- Under Nigeria's data protection law (NDPA), publish a privacy notice and retention period for teacher documents and request details before launch.
