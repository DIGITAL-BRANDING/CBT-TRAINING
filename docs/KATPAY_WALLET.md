# KatPay student wallet

The user wallet is stored in Postgres in kobo. KatPay API credentials must only be configured on the API service (Railway), never in the Cloudflare frontend.

## Railway variables

Set these in the API service:

```text
KATPAY_API_KEY=...
KATPAY_SECRET_KEY=...
KATPAY_MERCHANT_ID=...
KATPAY_CALLBACK_URL=https://YOUR-RAILWAY-API/v1/wallet/katpay/callback
```

Then deploy the migration with the API's existing `npm run prisma:deploy` step. If migrations are run manually, run it from `apps/api` against the production database.

## Wallet flow

- `GET /v1/wallet` returns the student's balance, recent transactions and KatPay virtual accounts. KatPay account creation needs the student's email and phone number.
- `POST /v1/wallet/fund` creates a one-time KatPay transfer payment. The user can complete it at KatPay checkout, then use **Verify payment** to check the merchant reference through KatPay's authenticated API. The wallet is credited once, only after KatPay reports `completed`.
- `GET /v1/wallet/banks` returns banks for the payout form.
- `POST /v1/wallet/transfers` reserves the student's balance and asks KatPay to send an outbound payout. `POST /v1/wallet/transfers/:reference/refresh` checks the payout status and returns funds for a confirmed failure.
- K-Tech airtime, data and result-token orders are charged to the student's wallet using the supplier's returned price. JAMB orders require per-service prices in the API variable `KTECH_JAMB_PRICES`, as the partner material available for this integration does not expose JAMB pricing. Example format: `{"original_result":1000}` with the actual service key and price agreed with K-Tech.

KatPay's permanent account numbers are displayed in the wallet. Their documentation describes a `virtual_account.payment_received` callback but does not show an account-transaction polling endpoint. The callback route here only acknowledges delivery; it does not credit the wallet. Permanent-account deposits therefore need a KatPay transaction lookup or a future callback processing route before they can be credited automatically. The wallet's **Fund wallet** flow uses the documented transfer-payment verification endpoint for automatic crediting.

## Deployment

Deploy the new Prisma migration before enabling the frontend wallet. KatPay credentials are not needed to build or deploy the UI, but funding, virtual-account generation and payouts stay unavailable until the variables above are configured and KatPay enables payouts for the merchant.
