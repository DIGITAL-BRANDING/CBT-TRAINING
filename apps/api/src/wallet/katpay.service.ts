import { Injectable, ServiceUnavailableException } from '@nestjs/common';

type JsonObject = Record<string, unknown>;
function asObject(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}

@Injectable()
export class KatpayService {
  get configured() {
    return Boolean(process.env.KATPAY_API_KEY?.trim() && process.env.KATPAY_SECRET_KEY?.trim() && process.env.KATPAY_MERCHANT_ID?.trim());
  }

  private headers() {
    if (!this.configured) throw new ServiceUnavailableException('KatPay API keys and merchant ID are not configured.');
    return {
      Authorization: 'Bearer ' + process.env.KATPAY_SECRET_KEY!.trim(),
      'api-key': process.env.KATPAY_API_KEY!.trim(),
      'Content-Type': 'application/json',
    };
  }

  private async request(path: string, method = 'GET', body?: JsonObject, absoluteUrl?: string) {
    const response = await fetch(absoluteUrl || 'https://api.katpay.co/v1' + path, {
      method, headers: this.headers(), body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20000),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      const message = result?.message || result?.error?.message;
      throw new Error(typeof message === 'string' ? message : 'KatPay returned HTTP ' + response.status + '.');
    }
    return result;
  }

  createVirtualAccounts(input: { name: string; email: string; phoneNumber: string }) {
    return this.request('/virtual-accounts', 'POST', {
      ...input, bankCode: ['WEMA', 'TITAN'], merchantID: process.env.KATPAY_MERCHANT_ID!.trim(),
    });
  }

  createTransferPayment(input: { amount: number; name: string; email: string; phone?: string; reference: string; callbackUrl: string }) {
    return this.request('/transfer-payments', 'POST', {
      amount: input.amount,
      customer_name: input.name,
      customer_email: input.email,
      ...(input.phone ? { customer_phone: input.phone } : {}),
      callback_url: input.callbackUrl,
      merchant_reference: input.reference,
      description: 'Kindness One wallet funding',
      metadata: { product: 'student_wallet' },
      expires_in: 30,
      currency: 'NGN',
    });
  }

  verifyTransfer(reference: string) {
    return this.request('/transfer-payments/verify/' + encodeURIComponent(reference));
  }

  async banks(): Promise<Array<{ bankCode: string; bankName: string }>> {
    const result = await this.request('', 'GET', undefined, 'https://api.katpay.co/api/bank-list');
    const rows = Array.isArray(result.data) ? result.data : asObject(result.data).banks;
    if (!Array.isArray(rows)) throw new ServiceUnavailableException('KatPay bank list response was not recognised.');
    return rows.flatMap((item: unknown) => {
      const bank = asObject(item);
      const bankCode = bank.bankCode ?? bank.bank_code;
      const bankName = bank.bankName ?? bank.bank_name;
      return typeof bankCode === 'string' && typeof bankName === 'string' ? [{ bankCode, bankName }] : [];
    });
  }

  createPayout(input: { amount: number; bankCode: string; accountNumber: string; accountName: string; reference: string }) {
    return this.request('/payouts', 'POST', {
      amount: input.amount, bank_code: input.bankCode, account_number: input.accountNumber,
      account_name: input.accountName, reference: input.reference, description: 'Kindness One wallet transfer',
    });
  }

  payoutStatus(reference: string) {
    return this.request('/payouts/' + encodeURIComponent(reference));
  }
}
