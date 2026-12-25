import { Injectable, ServiceUnavailableException } from '@nestjs/common';

export const NETWORKS = ['MTN', 'GLO', 'AIRTEL', '9MOBILE'] as const;
export type Network = typeof NETWORKS[number];
export const JAMB_SERVICES = [
  'cbt_practice_software', 'original_result', 'admission_letter', 'exam_slip', 'result_slip',
  'admission_status', 'reprint_registration_slip', 'reprint_change_of_course_slip',
  'reprint_original_result_slip', 'caps_score_screenshot', 'retrieve_jamb_email',
  'check_olevel_upload', 'reprint_indemnity_form', 'check_transfer_approval',
] as const;
export type JambService = typeof JAMB_SERVICES[number];
export type DataPlan = { id: string; name: string; price: number | null };
export type ExamType = 'WAEC' | 'NECO' | 'NABTEB' | 'NBAIS';
export type ExamTokenPrice = { examType: ExamType; service: string; label: string; unitPrice: number; inStock: number; isActive: boolean };
export const IDENTITY_SERVICE_CODES = [
  'NIN_BY_NIN_PREMIUM', 'NIN_BY_NIN_STANDARD', 'NIN_BY_NIN_REGULAR', 'NIN_BY_NIN_VNIN',
  'NIN_BY_PHONE_PREMIUM', 'NIN_BY_PHONE_STANDARD', 'NIN_BY_PHONE_REGULAR',
  'NIN_PERSONAL_INFO_BY_NIN', 'NIN_PERSONAL_INFO_BY_PHONE', 'NIN_BY_DEMOGRAPHIC',
  'BVN_SLIP_PREMIUM', 'BVN_SLIP_STANDARD',
] as const;
export type IdentityServiceCode = typeof IDENTITY_SERVICE_CODES[number];
export type IdentityService = { code: IdentityServiceCode; label: string; priceNaira: number };
export type IdentityPayload = { nin?: string; phone?: string; bvn?: string; firstName?: string; lastName?: string; dob?: string; gender?: 'MALE' | 'FEMALE' };
type JsonObject = Record<string, unknown>;

function requestTimeoutMs() {
  const configured = Number(process.env.KTECH_REQUEST_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0
    ? Math.min(180_000, Math.max(30_000, Math.trunc(configured)))
    : 90_000;
}

function providerTimeoutError(error: unknown) {
  if (error instanceof KtechApiError || error instanceof ServiceUnavailableException) return error;
  const name = error && typeof error === 'object' && 'name' in error ? String((error as { name?: unknown }).name) : '';
  if (name === 'TimeoutError' || name === 'AbortError') {
    return new ServiceUnavailableException('K-Tech took too long to respond. The request may still have completed; check My service orders before starting another verification.');
  }
  return new ServiceUnavailableException('Could not reach K-Tech. The request may still have completed; check My service orders before starting another verification.');
}

export class KtechApiError extends Error {
  constructor(public readonly status: number) { super('K-Tech returned HTTP ' + status + '.'); }
}

const identityDefinitions: Array<{ code: IdentityServiceCode; label: string; path: string; priceKey: IdentityServiceCode; tier?: string; input: 'nin' | 'phone' | 'demographic' | 'bvn' }> = [
  ...(['premium', 'standard', 'regular', 'vnin'] as const).map(tier => ({ code: ('NIN_BY_NIN_' + tier.toUpperCase()) as IdentityServiceCode, label: 'NIN verification by NIN · ' + tier, path: '/verification/nin/by-nin', priceKey: ('NIN_BY_NIN_' + tier.toUpperCase()) as IdentityServiceCode, tier, input: 'nin' as const })),
  ...(['premium', 'standard', 'regular'] as const).map(tier => ({ code: ('NIN_BY_PHONE_' + tier.toUpperCase()) as IdentityServiceCode, label: 'NIN verification by phone · ' + tier, path: '/verification/nin/by-phone', priceKey: ('NIN_BY_PHONE_' + tier.toUpperCase()) as IdentityServiceCode, tier, input: 'phone' as const })),
  { code: 'NIN_PERSONAL_INFO_BY_NIN', label: 'NIN personal information slip · by NIN', path: '/verification/nin/personal-info', priceKey: 'NIN_PERSONAL_INFO_BY_NIN', input: 'nin' },
  { code: 'NIN_PERSONAL_INFO_BY_PHONE', label: 'NIN personal information slip · by phone', path: '/verification/nin/personal-info', priceKey: 'NIN_PERSONAL_INFO_BY_PHONE', input: 'phone' },
  { code: 'NIN_BY_DEMOGRAPHIC', label: 'NIN verification · demographic details', path: '/verification/nin/by-demographic', priceKey: 'NIN_BY_DEMOGRAPHIC', input: 'demographic' },
  { code: 'BVN_SLIP_PREMIUM', label: 'BVN verification slip · premium', path: '/verification/bvn/slip', priceKey: 'BVN_SLIP_PREMIUM', tier: 'premium', input: 'bvn' },
  { code: 'BVN_SLIP_STANDARD', label: 'BVN verification slip · standard', path: '/verification/bvn/slip', priceKey: 'BVN_SLIP_STANDARD', tier: 'standard', input: 'bvn' },
];

function object(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}

export function transactionInfo(response: unknown, jamb = false, immediateSuccess = false) {
  const root = object(response);
  const data = object(root.data);
  const reference = data.reference ?? data.request_reference ?? data.request_ref ?? root.reference;
  const status = typeof data.status === 'string' ? data.status.toLowerCase() : '';
  const mapped = ['success', 'successful', 'completed', 'delivered'].includes(status) ? 'COMPLETED' as const
    : ['failed', 'declined', 'rejected', 'cancelled', 'canceled', 'refunded'].includes(status) ? 'DECLINED' as const
    : ['pending', 'processing', 'queued', 'in_progress'].includes(status) ? 'PENDING' as const
    : root.status === true && (typeof reference === 'string' || immediateSuccess) ? (jamb ? 'PENDING' as const : 'COMPLETED' as const)
    : root.status === false ? 'DECLINED' as const : 'REVIEW' as const;
  return { reference: typeof reference === 'string' ? reference : null, status: mapped, providerStatus: status || null };
}

@Injectable()
export class KtechService {
  get configured() { return Boolean(process.env.KTECH_API_KEY?.trim()); }
  get fulfilmentEnabled() { return this.configured; }

  private async request(path: string, body?: JsonObject, orderId?: string): Promise<unknown> {
    if (!this.configured) throw new ServiceUnavailableException('K-Tech is not configured.');
    try {
      const response = await fetch('https://k-tech.com.ng/api/v1' + path, {
        method: body ? 'POST' : 'GET',
        headers: {
          'X-API-Key': process.env.KTECH_API_KEY!.trim(),
          ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': 'kindness-' + orderId } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(requestTimeoutMs()),
      });
      if (!response.ok) throw new KtechApiError(response.status);
      return await response.json();
    } catch (error) { throw providerTimeoutError(error); }
  }

  async plans(network: Network): Promise<DataPlan[]> {
    const response = object(await this.request('/data/plans/' + network));
    const data = response.data;
    const rows = Array.isArray(data) ? data : object(data).plans;
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('K-Tech returned an unrecognised data plan catalogue.');
    return rows.flatMap(row => {
      const plan = object(row);
      const id = plan.id ?? plan.plan_id;
      const name = plan.name ?? plan.plan_name ?? plan.description;
      const price = Number(plan.price ?? plan.amount);
      if ((typeof id !== 'string' && typeof id !== 'number') || typeof name !== 'string') return [];
      return [{ id: String(id), name, price: Number.isFinite(price) && price > 0 ? price : null }];
    });
  }

  async examTokenPrices(): Promise<ExamTokenPrice[]> {
    const response = object(await this.request('/result-pins/prices'));
    if (response.status !== true || !Array.isArray(response.data)) throw new ServiceUnavailableException('K-Tech returned an unrecognised result token catalogue.');
    return response.data.flatMap(item => {
      const row = object(item);
      if (!['WAEC', 'NECO', 'NABTEB', 'NBAIS'].includes(String(row.exam_type))) return [];
      return [{ examType: row.exam_type as ExamType, service: String(row.service || ''), label: String(row.label || ''),
        unitPrice: Number(row.unit_price || 0), inStock: Number(row.in_stock || 0), isActive: row.is_active === true }];
    });
  }

  identityServices(configuredPrices: Record<string, number> = {}): IdentityService[] {
    let prices: Record<string, unknown> = {};
    try { prices = JSON.parse(process.env.KTECH_IDENTITY_PRICES_NAIRA || '{}') as Record<string, unknown>; }
    catch { throw new ServiceUnavailableException('KTECH_IDENTITY_PRICES_NAIRA must be valid JSON.'); }
    prices = { ...prices, ...configuredPrices };
    return identityDefinitions.flatMap(item => {
      const priceNaira = Number(prices[item.priceKey]);
      return Number.isFinite(priceNaira) && priceNaira > 0 ? [{ code: item.code, label: item.label, priceNaira }] : [];
    });
  }

  identityProduct(code: IdentityServiceCode, configuredPrices: Record<string, number> = {}) {
    const item = identityDefinitions.find(candidate => candidate.code === code);
    if (!item) throw new Error('Unsupported K-Tech identity service.');
    const priceNaira = this.identityServices(configuredPrices).find(service => service.code === code)?.priceNaira;
    if (!priceNaira) throw new ServiceUnavailableException('The price for this NIN/BVN service has not been configured yet.');
    return { ...item, priceNaira };
  }

  purchaseIdentity(orderId: string, code: IdentityServiceCode, payload: IdentityPayload) {
    const item = identityDefinitions.find(candidate => candidate.code === code);
    if (!item) throw new Error('Unsupported K-Tech identity service.');
    const body: JsonObject = item.input === 'demographic'
      ? { firstname: payload.firstName, lastname: payload.lastName, dob: payload.dob, ...(payload.gender ? { gender: payload.gender } : {}) }
      : item.input === 'bvn'
        ? { bvn: payload.bvn, tier: item.tier }
        : item.input === 'phone'
          ? { phone: payload.phone, ...(item.tier ? { tier: item.tier } : {}) }
          : { nin: payload.nin, ...(item.tier ? { tier: item.tier } : {}) };
    return this.request(item.path, body, orderId);
  }

  purchaseData(orderId: string, network: Network, planId: string, phone: string) {
    return this.request('/data/purchase', { network, plan_id: planId, phone }, orderId);
  }
  purchaseAirtime(orderId: string, network: Network, phone: string, amount: number) {
    return this.request('/airtime/purchase', { network, phone, amount }, orderId);
  }
  purchaseExamToken(orderId: string, examType: ExamType, quantity: number) {
    return this.request('/result-pins/' + examType + '/purchase', { quantity }, orderId);
  }
  submitJamb(orderId: string, service: JambService, registrationNumber: string, candidateFullName: string, examYear: number) {
    return this.request('/identity/jamb', {
      service, registration_number: registrationNumber, candidate_full_name: candidateFullName, exam_year: examYear,
    }, orderId);
  }
  transaction(reference: string) { return this.request('/transactions/' + encodeURIComponent(reference)); }
  jambRequest(reference: string) { return this.request('/identity/requests/' + encodeURIComponent(reference)); }
  async verificationSlip(reference: string) {
    if (!this.configured) throw new ServiceUnavailableException('K-Tech is not configured.');
    try {
      const response = await fetch('https://k-tech.com.ng/api/v1/verification/slip/' + encodeURIComponent(reference), {
        headers: { 'X-API-Key': process.env.KTECH_API_KEY!.trim() }, signal: AbortSignal.timeout(requestTimeoutMs()),
      });
      if (!response.ok) throw new KtechApiError(response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > 25 * 1024 * 1024) throw new ServiceUnavailableException('K-Tech returned a slip that is too large to download.');
      if (bytes.subarray(0, 5).toString('ascii') === '%PDF-') {
        return { status: true, data: { pdf_base64: bytes.toString('base64'), content_type: response.headers.get('content-type') || 'application/pdf' } };
      }
      try { return JSON.parse(bytes.toString('utf8')) as unknown; }
      catch { throw new ServiceUnavailableException('K-Tech returned an unrecognised verification slip response.'); }
    } catch (error) { throw providerTimeoutError(error); }
  }
}
