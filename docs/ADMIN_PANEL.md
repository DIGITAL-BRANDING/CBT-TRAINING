# Admin panel (AdminJS)

The API serves a staff panel at `https://YOUR-API/admin`, with a dashboard, operational reports and a profit and pricing page.

## Turning it on

1. Set `ADMIN_SESSION_SECRET` on the API service (Railway): a random value of at least 32 characters. Without it the panel stays off. `openssl rand -hex 32` makes one.
2. Deploy, then run `npm run prisma:deploy` (the Docker start command already does). This adds the `AdminSession` table.
3. Open `/admin` on the API address (not the web app address) and sign in with a staff email and password. **Change the seeded admin password first.**

## Who can do what

| Area | Admin | Editor |
|---|---|---|
| Users, teachers, lesson disputes, wallets, money reports, pricing | Yes | No |
| Help requests (start, complete, reject and refund) | Yes | Yes |
| News, books, questions, subjects and topics | Yes | Yes |
| Service orders and CBT sessions | View | View |

Students cannot sign in.

## Rules built into the panel

- Wallets and transactions are view only. Approving, refunding and releasing use the same services as the app, so money moves once.
- The **Operational reports** page covers students, CBT sessions, published content, service order statuses, wallet funding, service payments, payouts and stale funding items. The resource list also includes every exam session for support and result investigations.
- The **ALOC question import** page lets staff preview and import a bounded cursor page from ALOC into the local question bank. Imports use the existing dry-run/DRAFT/publish workflow.
- The **Security** section is read-only and exposes the permission catalogue and audit events without exposing password hashes, refresh-token hashes or provider payloads.
- Only listed fields can be written (`src/admin/safe-resource.ts`). Password hashes, result PIN data and book text are never sent to the panel.
- Sessions last 8 hours, are stored in the database and use a `SameSite=Strict` cookie. A removed or demoted staff member loses access on the next request.
- Sign-in attempts are limited per address.
- API access tokens are short-lived and refresh sessions rotate on use. A password change revokes all active refresh sessions.

## Still done on the website's `/board` page

Uploading book PDFs and covers, attaching result documents, importing questions and editing landing page content.

## Development

Dashboard components are in `apps/api/admin-ui`. The Dockerfile bundles them at build time and sets `ADMIN_JS_SKIP_BUNDLE=true`.
