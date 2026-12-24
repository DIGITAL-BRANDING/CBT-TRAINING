# KatPay student wallet

The user wallet is stored in Postgres in kobo. KatPay API credentials must only be configured on the API service (Railway), never in the Cloudflare frontend.

## Railway variables

Set these in the API service:

```text
KATPAY_API_KEY=...
KATPAY_SECRET_KEY=...
KATPAY_MERCHANT_ID=...
KATPAY_CALLBACK_URL=https://YOUR-RAILWAY-API/v1/wallet/katpay/callback
# Optional emergency switch. Leave unset (enabled) in normal operation.
KATPAY_STATIC_WEBHOOK_CREDIT=on
```

Then deploy the migration with the API's existing `npm run prisma:deploy` step. If migrations are run manually, run it from `apps/api` against the production database.

## Wallet flow

- `GET /v1/wallet` returns the student's balance, recent transactions and KatPay virtual accounts. KatPay account creation needs the student's email and phone number.
- `POST /v1/wallet/fund` creates a one-time KatPay transfer payment. The user can complete it at KatPay checkout, then use **Verify payment** to check the merchant reference through KatPay's authenticated API. The wallet is credited once, only after KatPay reports `completed`.
- `GET /v1/wallet/banks` returns banks for the payout form.
- `POST /v1/wallet/transfers` reserves the student's balance and asks KatPay to send an outbound payout. `POST /v1/wallet/transfers/:reference/refresh` checks the payout status and returns funds for a confirmed failure.
- K-Tech airtime, data and result-token orders are charged to the student's wallet using the supplier's returned price. JAMB orders require per-service prices in the API variable `KTECH_JAMB_PRICES`, as the partner material available for this integration does not expose JAMB pricing. Example format: `{"original_result":1000}` with the actual service key and price agreed with K-Tech.

KatPay's permanent account numbers are displayed in the wallet. The documented `virtual_account.payment_received` callback is matched to the account number stored on a student's wallet, checks the configured merchant and successful NGN status, and credits the documented `fees.net_amount` (the amount that reached the merchant) in an idempotent database transaction. A repeated delivery with the same provider transaction ID is acknowledged without a second credit. Set `KATPAY_STATIC_WEBHOOK_CREDIT=off` only as an emergency stop.

The dynamic **Fund wallet** flow uses the authenticated transfer-payment verification endpoint. A webhook or the student's Verify button can trigger it, and a background reconciliation job retries pending, processing and review entries every minute for 24 hours. The status guard credits each funding reference at most once.

The callback endpoint matches the account, provider reference, amount and merchant before changing a balance. KatPay's documented static-account payload does not provide a transaction lookup endpoint, so a missing or unmatched account is acknowledged and logged for operator review rather than credited to an arbitrary wallet.

## Deployment

Deploy the new Prisma migration before enabling the frontend wallet. KatPay credentials are not needed to build or deploy the UI, but funding, virtual-account generation and payouts stay unavailable until the variables above are configured and KatPay enables payouts for the merchant.
