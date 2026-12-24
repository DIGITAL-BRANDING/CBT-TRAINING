// Pure helpers (no Nest, no DB): extract payment identifiers and the documented permanent-account event.
// Dynamic transfer payments are re-verified through KatPay by the service; virtual-account events are
// validated and made idempotent there before their net amount is posted to a matching wallet.
const MERCHANT_REF = /KCB-FUND-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

type JsonRecord = Record<string, unknown>;

function record(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonRecord : {};
}

function numberValue(value: unknown): number | undefined {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : undefined;
}

function stringValue(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

/**
 * Reads the documented KatPay permanent-account event. This helper deliberately does not decide
 * whether the payment is trusted; the wallet service still matches the account and merchant and
 * applies an idempotency check before changing a balance.
 */
export function extractVirtualAccountPayment(body: unknown) {
  let parsed: unknown = body;
  if (typeof body === 'string') {
    try { parsed = JSON.parse(body); } catch { return null; }
  }
  const root = record(parsed);
  const eventType = stringValue(root.event_type ?? root.eventType);
  if (eventType !== 'virtual_account.payment_received') return null;

  const data = record(root.data);
  const account = record(data.virtual_account ?? data.virtualAccount);
  const transaction = record(data.transaction);
  const merchant = record(data.merchant);
  const fees = record(data.fees);
  const accountNumber = stringValue(account.account_number ?? account.accountNumber);
  const providerReference = stringValue(transaction.id ?? transaction.reference ?? transaction.order_no ?? transaction.orderNo);
  if (!accountNumber || !providerReference) return null;

  const orderAmount = numberValue(transaction.order_amount ?? transaction.orderAmount)
    ?? (numberValue(transaction.order_amount_cents ?? transaction.orderAmountCents) ?? 0) / 100;
  const grossAmount = numberValue(fees.gross_amount ?? fees.grossAmount) ?? orderAmount;
  const feeAmount = numberValue(fees.fee_amount ?? fees.feeAmount) ?? 0;
  const netAmount = numberValue(fees.net_amount ?? fees.netAmount);
  // KatPay's net amount is the amount that actually reached the merchant balance. It is the
  // amount the student's wallet should receive; fall back to gross minus fee for older payloads.
  const amountNaira = netAmount ?? (grossAmount - feeAmount);

  return {
    eventType,
    accountNumber,
    merchantId: stringValue(merchant.merchant_id ?? merchant.merchantId),
    providerReference,
    status: transaction.order_status ?? transaction.orderStatus,
    currency: stringValue(transaction.currency)?.toUpperCase() || 'NGN',
    amountNaira,
    grossAmountNaira: grossAmount,
    feeAmountNaira: feeAmount,
    netAmountNaira: netAmount,
  };
}

export function extractCandidates(body: unknown): { references: string[]; uuids: string[] } {
  let text = '';
  try {
    text = typeof body === 'string' ? body : JSON.stringify(body ?? {});
  } catch {
    text = '';
  }
  return {
    references: [...new Set(text.match(MERCHANT_REF) ?? [])],
    uuids: [...new Set(text.match(UUID) ?? [])],
  };
}
