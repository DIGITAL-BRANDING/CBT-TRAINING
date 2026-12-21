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
type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}

export function transactionInfo(response: unknown, jamb = false) {
  const root = object(response);
  const data = object(root.data);
  const reference = data.reference ?? data.request_reference ?? data.request_ref;
  const status = typeof data.status === 'string' ? data.status.toLowerCase() : '';
  const mapped = ['success', 'successful', 'completed', 'delivered'].includes(status) ? 'COMPLETED' as const
    : ['failed', 'declined', 'rejected', 'cancelled', 'canceled', 'refunded'].includes(status) ? 'DECLINED' as const
    : ['pending', 'processing', 'queued', 'in_progress'].includes(status) ? 'PENDING' as const
    : root.status === true && typeof reference === 'string' ? (jamb ? 'PENDING' as const : 'COMPLETED' as const) : 'REVIEW' as const;
  return { reference: typeof reference === 'string' ? reference : null, status: mapped, providerStatus: status || null };
}

@Injectable()
export class KtechService {
  get configured() { return Boolean(process.env.KTECH_API_KEY?.trim()); }
  get fulfilmentEnabled() { return this.configured; }

  private async request(path: string, body?: JsonObject, orderId?: string): Promise<unknown> {
    if (!this.configured) throw new ServiceUnavailableException('K-Tech is not configured.');
    const response = await fetch('https://k-tech.com.ng/api/v1' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        'X-API-Key': process.env.KTECH_API_KEY!.trim(),
        ...(body ? { 'Content-Type': 'application/json', 'Idempotency-Key': 'kindness-' + orderId } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error('K-Tech returned HTTP ' + response.status + '.');
    return response.json();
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
}
