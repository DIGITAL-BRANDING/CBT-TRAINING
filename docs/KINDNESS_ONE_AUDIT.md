# KINDNESS ONE repository audit

Audit baseline for the existing project as it becomes the KINDNESS ONE student and commerce platform.

## Scope and current architecture

This is an enhancement of the existing application, not a rebuild.

| Layer | Current implementation |
|---|---|
| API | NestJS REST API under `/v1`, global validation and throttling, Swagger in non-production or when enabled |
| Database | PostgreSQL/Supabase through Prisma; 31 current models, 20 enums and 9 committed migrations |
| Student client | React + TypeScript PWA, hash-based routes, Cloudflare Worker `/v1/*` proxy |
| Offline | IndexedDB session snapshots and answer outbox; latest `clientUpdatedAt` wins on sync |
| Authentication | Short-lived JWT access tokens, rotating hashed refresh sessions, email or Nigerian phone login, contact-verification records; roles currently `STUDENT`, `EDITOR`, `ADMIN` |
| Admin | AdminJS at API `/admin`; frontend `/board` is a separate staff/import and portal-content workspace |
| Providers | K-Tech and KatPay clients with a normalized provider/product registry, transaction state and webhook inbox; credentials stay on Railway |
| Deployment | API Dockerfile/Railway, frontend Cloudflare Worker/Pages assets |

### Existing API modules

- Auth and profile management.
- Exam catalogue, subjects and study tracks.
- Question browsing, answer checking, CSV/XLSX import and publishing workflow.
- CBT sessions, snapshots, scoring, server deadline enforcement and offline answer sync.
- K-Tech airtime, data, result tokens and JAMB service orders.
- KatPay wallet funding, virtual accounts, payouts, webhook credit and funding reconciliation.
- Student help requests, teachers, lessons, books and education news.
- Pricing settings, AdminJS resources and operational reports.

## Phase 1 implementation status

The first approved milestone is now implemented as a compatibility migration:

- `RefreshSession` stores only hashed rotating refresh tokens; access tokens are short-lived and role lookup is refreshed from the database on each request.
- `ContactVerification` stores expiring email/phone codes and verified timestamps. Delivery is intentionally provider-neutral; local non-production debugging can be enabled with `AUTH_VERIFICATION_DEBUG=true`, while production needs an approved email/SMS provider before codes are exposed to users.
- `Permission` and `RolePermission` provide data-driven permissions while preserving the existing roles. Question import, question publishing, pricing and staff service-order routes now use deterministic auth + role + permission guards.
- `AuditEvent` records registration, login failures/successes, refresh, logout, profile updates, password changes and contact-verification events. AdminJS exposes the permission catalogue and audit events read-only.
- Password change revokes all active refresh sessions.

## Completed features

### Education and CBT

- JAMB, WAEC and NECO catalogue records with subject grouping/study tracks.
- Published question bank with correct answers withheld from normal browsing.
- Question-bank and practice filters can list available years; practice sessions can be restricted to a selected past-question year.
- CSV/XLSX validation, dry-run import, strict mode, idempotent fingerprints and editor publishing.
- Randomized session question sets frozen in `SessionQuestion.snapshot`.
- Practice feedback and exam-mode result review.
- Server-side deadlines with a short clock-drift grace window.
- IndexedDB answer queue, replay-safe batches and final submission after reconnect.
- JAMB objective PDF resources are shipped as frontend public assets.

The CBT catalogue currently exposes JAMB, WAEC and NECO. NABTEB and NBAIS are present in result-token/result-checking services, but are not yet seeded as full CBT examination boards.

### Digital services

- K-Tech result-token catalogue and purchase flow for WAEC, NECO, NABTEB and NBAIS.
- K-Tech airtime and data plans/purchases.
- K-Tech manual JAMB request catalogue with configurable prices.
- Idempotent service order IDs, provider references, pending/review states, status refresh and retry flow.
- Student-facing PIN, result-checking, JAMB and VTU pages.

### Wallet and payments

- Student wallet stored in kobo with wallet transactions.
- KatPay virtual account creation after profile contact details are present.
- KatPay transfer funding, authenticated verification, payout creation and payout refresh.
- Permanent virtual-account webhook routing by account number, net amount crediting and duplicate protection.
- Background reconciliation of pending dynamic funding entries.
- Service-order holds and refunds, teacher earnings and book purchases use wallet transactions.

### Learning centre and operations

- Paid help requests with staff workflow and refund/capture behaviour.
- Teacher profiles, document upload, approval/suspension and lesson escrow-like flow.
- Books/PDFs, covers, purchases and education news.
- AdminJS account, content, services, CBT, wallet, transaction and pricing resources.
- AdminJS operational report covering students, sessions, content, service orders, wallet totals and ledger variance.

### Phase 3 — Provider and commerce foundation (completed)

- Provider registry for K-Tech, KatPay and ALOC, with normalized commerce products and provider-product mappings.
- Idempotent provider transactions for K-Tech service orders, KatPay funding/payouts and permanent-account credits.
- Immutable KatPay webhook inbox records with event identity, processing status and failure details.
- Provider status transitions are recorded alongside the existing service-order and wallet state machines; existing student flows remain compatible.
- AdminJS exposes provider catalogue, mappings, transactions and webhook evidence read-only under **Providers & commerce**.

This is deliberately the safe foundation slice. Queue workers, price books, protected voucher inventory and a full adapter plug-in interface remain follow-up work for higher volume and reseller operations.

## Incomplete features and gaps against the KINDNESS ONE plan

### Identity and access

- Contact verification storage/endpoints now exist, but actual email/SMS delivery, password reset, MFA and a full account-security UI still need provider/product decisions.
- Refresh tokens are rotated and hashed server-side; the PWA still stores the current token pair in browser `localStorage`, so a hardened browser session strategy remains future work.
- Permission tables and guards now exist for the first sensitive routes, but the full permission matrix and future finance/product/support/agent/centre roles are not yet modelled.

### Financial foundation

- Phase 2's bounded ledger slice is now in place: `LedgerAccount`, `LedgerTransaction` and `LedgerEntry` use balanced double-entry postings, while `Wallet.balanceKobo` remains the compatibility projection.
- New funding, earnings, service purchases and payouts post a ledger transaction in the same database transaction as the wallet movement. Failed holds create a reversal transaction instead of editing history.
- Existing wallet balances are backfilled as auditable opening snapshots. AdminJS exposes the ledger read-only and the operational report shows wallet-to-ledger projection variance.
- No first-class payment, refund, reversal or reconciliation-run entities.
- No external-provider settlement report or operator reconciliation queue beyond stale funding counts.
- Provider webhook evidence is now stored in `ProviderWebhookEvent`; signature/authenticity verification and a reconciliation queue remain future work.
- Pricing and service charges are recorded, but there is no unified tax/fee/commission accounting model.

### Commerce and inventory

- No product/category/order/order-item model independent of `ServiceOrder` and `BookPurchase`.
- No cart, voucher inventory, voucher batches, PIN allocation or stock reservation model.
- Result-token PIN payload is stored in `ServiceOrder.providerData`; there is no dedicated protected voucher inventory/audit workflow.
- No retail/agent/wholesale price books or effective-date pricing.

### Provider integration engine (remaining work)

- K-Tech and KatPay still have provider-specific HTTP clients; the new normalized registry is the compatibility boundary, but a fully interchangeable adapter plug-in interface is still future work.
- No provider credentials table or health monitor; credentials remain environment-managed by design.
- No queue/worker for slow provider calls; requests run inside HTTP handlers and a process timer handles wallet reconciliation.
- No documented fallback provider strategy.

### Resellers and centres

- No agent registration, verification, levels, reseller prices, commissions or referral model.
- No centre/tenant model, centre members, staff permissions, computers/seats, centre students or CBT scheduling.
- No tenant isolation boundary because centre tenancy does not yet exist.

### Service management

- `AssistService` and `AssistRequest` cover a useful first workflow, but requirements are fixed fields rather than dynamic forms.
- No assignment history, status history, SLA timers, customer notifications or service-specific fulfilment records.
- The system correctly avoids asking for official portal passwords, but there is no formal service data-retention policy in the application.

### Notifications, support and analytics

- No notification, support-ticket or message models.
- No email/SMS provider integration.
- Admin reports are useful for current operations but are not a general analytics/event pipeline.
- No structured audit log for sensitive actions such as price changes, refunds, role changes or content publication.

### Production readiness

- Unit tests exist for import, sessions, pricing, admin safety, file handling, study areas and selected service logic; there are no complete wallet/payment, AdminJS, provider, ledger, webhook or end-to-end suites.
- No CI workflow, load test, backup verification or disaster-recovery runbook is committed.
- Uploaded files are stored in PostgreSQL; object storage is needed before a large book/document library.
- The frontend is a compact hash-router application rather than a permission-aware dashboard shell for all planned user types.

## Technical debt and risk register

| Priority | Finding | Why it matters | Recommended treatment |
|---|---|---|---|
| P0 | Mutable wallet balance without double-entry ledger | Financial audit and reversal history are limited | Add ledger accounts/entries behind existing wallet service; migrate by reconciliation, not by deleting current tables |
| P1 | Contact-code delivery and password recovery providers are not connected | Verification records exist, but users cannot receive production codes yet | Choose approved email/SMS and recovery flows before enforcing verified contacts |
| P1 | Provider calls in request handlers | Slow/failed suppliers tie up HTTP requests and complicate retries | Keep the provider transaction state machine as the source of truth; add a worker when volume justifies it |
| P1 | Three coarse roles | Staff can only be separated by broad role checks | Add permission definitions and role-permission assignments while keeping existing roles compatible |
| P1 | No provider/webhook inbox | Reconciliation investigations lack immutable provider evidence | **Resolved in Phase 3:** store provider events and processing outcomes in the webhook inbox |
| P1 | Result PINs kept in generic JSON | Inventory, allocation and access controls will not scale | Introduce protected voucher inventory only after current service flow is covered by tests |
| P1 | Files in Postgres | Database growth and backups become expensive | Move large assets to Supabase Storage/S3-compatible storage with signed access |
| P2 | No notifications/support tickets | Users and staff must poll pages | Add notification/outbox primitives after core transaction state machines are stable |
| P2 | No centre tenancy | Centre features cannot be safely added by UI-only changes | Add tenant keys and backend scoping before centre dashboards |

## Database gap analysis

The current schema should be extended in place. The following additions are the smallest coherent groups, rather than a second parallel database:

1. **Identity:** profile/contact verification, refresh sessions, permission definitions, role-permission links and security/audit events.
2. **Finance:** ledger accounts, ledger transactions, ledger entries, payment attempts, refunds/reversals and reconciliation runs/items. Existing `Wallet` remains a compatibility projection during migration.
3. **Commerce:** categories, products, price books, product availability, orders, order items, fulfilment records and protected voucher inventory.
4. **Providers:** provider definitions, product mappings, provider transactions, webhook inbox/events and health snapshots.
5. **Resellers:** agent profile/approval, levels, prices, commissions and referrals.
6. **Centres:** centres, memberships, centre roles, computers/seats, centre students and CBT schedules.
7. **Services and system:** service definitions/requirements, requests, assignments, status history, notifications, support tickets and audit logs.

All financial and provider entities must use UUIDs, integer minor units, unique idempotency/reference keys, explicit status transitions and indexes for reconciliation queries.

## Recommended implementation roadmap

### Phase 0 — Audit baseline (current)

- Preserve the current CBT and service flows.
- Keep this document and update it after each milestone.
- Do not introduce a large migration before a bounded design and rollback plan exists.

### Phase 1 — Identity, permissions and audit

- Add contact verification and refresh sessions.
- Add backend permission checks without removing current role compatibility.
- Add audit events for staff, money, provider and content actions.
- Add security/account recovery screens.

### Phase 2 — Financial foundation

- Introduce double-entry ledger tables and posting helpers. **Completed as the bounded ledger slice in migration `20261223120000_financial_ledger_slice`.**
- Make wallet balance a projection maintained in the same transaction as ledger entries. **Completed for funding, earnings, service purchases and payouts.**
- Model payment attempts, refunds, reversals and reconciliation items. **Reversals and reporting are in place; first-class payment/reconciliation entities remain the next finance increment.**
- Backfill and reconcile existing wallet transactions before switching new flows. **Existing balances are opening snapshots; old transaction history is preserved and new movements are ledger-posted.**

### Phase 3 — Provider and commerce engine (foundation delivered)

- Add a normalized provider/product boundary while preserving the existing K-Tech and KatPay clients.
- Add provider transaction/webhook inbox records and explicit state transitions. **Completed in migration `20261224100000_provider_commerce_engine`.**
- Register the first commerce products and provider mappings; service orders remain the compatibility order/fulfilment record for this bounded slice.
- Protected PIN inventory, price books and one-time allocation constraints remain the next commerce increment.

### Phase 4 — Admin operations

- Add permission-aware AdminJS navigation for finance, products, services, support and content.
- Add refund/reversal/reconciliation work queues and immutable audit views.
- Keep technical settings separate from ordinary business operations.

### Phase 5 — Agents and business centres

- Add agent onboarding/pricing/commission flows.
- Add centre tenancy, memberships and backend tenant scoping.
- Add centre CBT scheduling, student management and centre reports.

### Phase 6 — Notifications and analytics

- Add an outbox-based notification model and email/SMS adapters.
- Add support tickets, user activity reports and operational dashboards.

### Phase 7 — Production readiness

- Add integration and end-to-end suites for auth, permissions, wallet accounting, webhooks, duplicate fulfillment, refunds, provider timeouts, offline sync and tenant isolation.
- Add CI, monitoring, backup/restore drills, load testing and a deployment/rollback runbook.

## Immediate next milestone

Phase 3's provider/commerce foundation is complete. The next implementation should extend operations carefully with:

- protected voucher inventory and price books;
- provider adapter contracts and health checks;
- integration coverage for duplicate credits, refunds, reversals and provider timeouts;
- AdminJS reconciliation queues and immutable audit views before agent or centre migration.

This keeps the existing CBT, K-Tech and KatPay functionality intact while creating the foundation required for agents, centres and a larger commerce catalogue.
