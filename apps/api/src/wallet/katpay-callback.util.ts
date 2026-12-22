// Pure helper (no Nest, no DB): finds the identifiers of OUR funding requests inside a webhook body.
// The body itself is never trusted for amounts or status; it is only used to know which payment to ask KatPay about.
const MERCHANT_REF = /KCB-FUND-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;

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
