# Phase 3 — Provider and commerce foundation

Kindness One's Phase 3 adds a safe commerce boundary without breaking the existing student routes.

## Delivered

- `Provider` registers K-Tech, KatPay and ALOC while credentials remain environment variables on Railway.
- `CommerceProduct` and `ProviderProduct` normalize the initial catalogue (airtime, data, exam pins, JAMB services, wallet funding, payouts and question content).
- `ProviderTransaction` gives each supplier call an idempotency key, request/response evidence, external reference and explicit status (`CREATED`, `SUBMITTED`, `PENDING`, `COMPLETED`, `FAILED` or `REVIEW`).
- `ProviderWebhookEvent` is an immutable inbox for provider events. KatPay event IDs (or a deterministic payload hash) are stored before processing, with `RECEIVED`, `PROCESSED`, `FAILED` and `IGNORED` outcomes.
- K-Tech service orders and KatPay funding, payout and virtual-account credits write provider transaction state alongside the existing wallet/order state machine.
- AdminJS exposes the provider catalogue, mappings, transaction attempts and webhook evidence under **Providers & commerce**.

## Migration and deployment

The schema migration is `apps/api/prisma/migrations/20261224100000_provider_commerce_engine`. Railway's container startup runs `prisma migrate deploy` before the API starts. For a manual deployment check, run:

```text
cd apps/api
npm run prisma:deploy
```

Then rebuild the API and AdminJS bundle. No provider secret is stored in the database; keep K-Tech and KatPay credentials in Railway variables.

## Deliberate follow-up

This bounded slice does not yet expose a cart, retail/agent price books, protected voucher inventory, queue workers or a plug-in adapter system. Those additions should build on these tables and idempotency rules rather than introducing another order ledger.
