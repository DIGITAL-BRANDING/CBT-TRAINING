# Phase 2 — Financial ledger slice

This milestone adds a small double-entry foundation without replacing the existing wallet API.

## What changed

- `LedgerAccount` stores platform/system accounts and one liability account per student wallet.
- `LedgerTransaction` is the balanced, idempotent journal header.
- `LedgerEntry` stores debit/credit lines in integer kobo.
- `Wallet.balanceKobo` remains the compatibility projection used by the current PWA and service flows.
- New funding, earnings, service purchases and payouts post ledger lines in the same Prisma transaction as the wallet change.
- Failed service holds and failed payouts create a reversal journal; the original transaction is marked `REVERSED` and is never edited.
- Existing positive wallet balances receive an `OPENING` journal during migration. Existing `WalletTransaction` rows are retained.
- AdminJS exposes ledger accounts, transactions and entries as read-only money resources. The operational report shows both the legacy movement calculation and the wallet-ledger projection variance.

## Account rules

| Movement | Debit | Credit |
|---|---|---|
| Funding / teacher earning | `SYSTEM_CASH` | `WALLET:<walletId>` |
| Service purchase | `WALLET:<walletId>` | `SYSTEM_PROVIDER_PAYABLE` |
| Payout initiation | `WALLET:<walletId>` | `SYSTEM_PAYOUT_CLEARING` |
| Opening wallet balance | `SYSTEM_OPENING_EQUITY` | `WALLET:<walletId>` |

Every journal must have positive whole-kobo lines and equal debit and credit totals. The `LEDGER:<wallet transaction reference>` unique key makes retries safe.

## Deployment

The API migration is:

`apps/api/prisma/migrations/20261223120000_financial_ledger_slice/migration.sql`

Railway should run the normal API release command (`prisma migrate deploy` is already part of the production deployment flow). If deploying manually from the API directory, run:

```bash
npm run prisma:deploy
npm run prisma:generate
```

The migration is additive. It does not delete wallet rows or old wallet transactions. Review the AdminJS operational report after deployment and investigate a non-zero `Wallet / ledger projection variance` before enabling any future finance automation.

## Deliberate follow-up work

This is not yet the complete finance engine. Payment-attempt records, an immutable provider-webhook inbox, reconciliation runs/items, fee/tax/commission accounts and automated integration tests remain the next Phase 2 increment.
