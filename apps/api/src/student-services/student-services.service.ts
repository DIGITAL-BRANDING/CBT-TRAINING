import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import { Prisma, ProviderTransactionStatus, ServiceOrder, ServiceOrderKind, ServiceOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExamType, IdentityPayload, IdentityServiceCode, JambService, KtechApiError, KtechService, Network, transactionInfo } from './ktech.service';
import { CreateServiceOrderDto } from './student-services.dto';
import { WalletService } from '../wallet/wallet.service';
import { PricingService } from '../pricing/pricing.service';
import { airtimeCharge, dataCharge, pinCharge } from '../pricing/pricing';
import { CommerceService } from '../commerce/commerce.service';
import { createVerificationSlipPdf } from './verification-slip.pdf';

type Details = Record<string, string | number | null>;

const PDF_KEYS = new Set(['pdf_base64', 'pdfbase64', 'file_base64', 'filebase64', 'slip_base64', 'slipbase64', 'base64']);
function pdfBuffer(value: unknown, pdfContext = false, depth = 0): Buffer | null {
  if (depth > 7 || !value) return null;
  if (typeof value === 'string') {
    const encoded = value.replace(/^data:[^;,]+;base64,/i, '').replace(/\s+/g, '');
    if (!pdfContext || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) return null;
    const buffer = Buffer.from(encoded, 'base64');
    return buffer.length <= 25 * 1024 * 1024 && buffer.subarray(0, 5).toString('ascii') === '%PDF-' ? buffer : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) { const found = pdfBuffer(item, pdfContext, depth + 1); if (found) return found; }
    return null;
  }
  if (typeof value !== 'object') return null;
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const normalized = key.toLowerCase().replace(/[^a-z]/g, '');
    const context = pdfContext || /pdf|slip|file|document/.test(normalized);
    const found = pdfBuffer(child, context || PDF_KEYS.has(normalized), depth + 1);
    if (found) return found;
  }
  return null;
}

function hidePdfData(value: unknown, depth = 0, pdfContext = false): unknown {
  if (depth > 7 || !value) return value;
  if (typeof value === 'string') return pdfContext && pdfBuffer(value, true) ? '[Available for secure download]' : value;
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => hidePdfData(item, depth + 1, pdfContext));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([key, child]) => {
    const normalized = key.toLowerCase().replace(/[^a-z]/g, '');
    const slipContext = pdfContext || /pdf|slip|file|document/.test(normalized);
    const isPdfValue = PDF_KEYS.has(normalized) || ['pdf', 'slip', 'file', 'document'].includes(normalized);
    return [key, typeof child === 'string' && slipContext && (isPdfValue || !!pdfBuffer(child, true))
      ? '[Available for secure download]' : hidePdfData(child, depth + 1, slipContext)];
  }));
}

function identityKey() {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) throw new ServiceUnavailableException('Identity order encryption is not configured.');
  return createHash('sha256').update('kindness-one:identity-order:v1:' + secret).digest();
}
function protectJson(payload: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', identityKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), encrypted.toString('base64url')].join('.');
}
function revealJson(value: unknown): unknown {
  if (typeof value !== 'string') throw new ServiceUnavailableException('This identity order cannot be retried safely.');
  const [version, iv, tag, ciphertext] = value.split('.');
  if (version !== 'v1' || !iv || !tag || !ciphertext) throw new ServiceUnavailableException('This identity order cannot be retried safely.');
  try {
    const decipher = createDecipheriv('aes-256-gcm', identityKey(), Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(ciphertext, 'base64url')), decipher.final()]).toString('utf8')) as unknown;
  } catch { throw new ServiceUnavailableException('This identity order cannot be decrypted with the current application secret.'); }
}
function protectIdentity(payload: IdentityPayload) { return protectJson(payload); }
function revealIdentity(value: unknown): IdentityPayload { return revealJson(value) as IdentityPayload; }

function safeProviderResult(value: unknown) {
  const root = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const data = root.data && typeof root.data === 'object' ? root.data as Record<string, unknown> : {};
  const reference = data.reference ?? data.request_reference ?? data.request_ref ?? root.reference;
  return { status: root.status, message: root.message, data: typeof reference === 'string' ? { reference } : {} };
}

@Injectable()
export class StudentServicesService {
  constructor(private db: PrismaService, private ktech: KtechService, private wallet: WalletService, private pricing: PricingService, private commerce: CommerceService) {}

  /** Supplier data plans with the platform markup applied: exactly what the student will be charged. */
  async plans(network: Network) {
    const [plans, pricing] = await Promise.all([this.ktech.plans(network), this.pricing.get()]);
    return plans.map(plan => ({ ...plan, price: plan.price === null || plan.price <= 0 ? plan.price : dataCharge(plan.price, pricing) }));
  }

  async pinPrices() {
    const [prices, pricing] = await Promise.all([this.ktech.examTokenPrices(), this.pricing.get()]);
    return prices.map(pin => ({ ...pin, unitPrice: pinCharge(pin.unitPrice, pricing) }));
  }

  async jambServices() {
    if (!this.ktech.configured) return [];
    const prices = (await this.pricing.getServicePrices()).jamb;
    return Object.entries(prices).flatMap(([service, priceNaira]) => priceNaira > 0 ? [{ service, priceNaira }] : []);
  }

  availability() {
    return { configured: this.ktech.configured, fulfilmentEnabled: this.ktech.fulfilmentEnabled, examPins: this.ktech.configured, electricity: false };
  }

  async identityServices() {
    if (!this.ktech.configured) return { configured: false, services: [] };
    const prices = await this.pricing.getServicePrices();
    return { configured: true, services: this.ktech.identityServices(prices.identity) };
  }

  private identityPayload(dto: CreateServiceOrderDto): IdentityPayload {
    const service = dto.identityService;
    if (!service) throw new BadRequestException('Choose a NIN or BVN verification service.');
    const input = service === 'NIN_BY_DEMOGRAPHIC' ? 'demographic'
      : service.startsWith('BVN_') ? 'bvn'
      : service.includes('_BY_PHONE') ? 'phone' : 'nin';
    if (input === 'nin') {
      if (!dto.nin) throw new BadRequestException('Enter the 11-digit NIN number.');
      return { nin: dto.nin };
    }
    if (input === 'phone') {
      if (!dto.identityPhone) throw new BadRequestException('Enter the phone number registered to the NIN.');
      return { phone: dto.identityPhone };
    }
    if (input === 'bvn') {
      if (!dto.bvn) throw new BadRequestException('Enter the 11-digit BVN number.');
      return { bvn: dto.bvn };
    }
    const parsedDob = dto.dob ? new Date(dto.dob + 'T00:00:00.000Z') : null;
    if (!dto.firstName?.trim() || !dto.lastName?.trim() || !dto.dob || !parsedDob || Number.isNaN(parsedDob.getTime()) || parsedDob.toISOString().slice(0, 10) !== dto.dob) {
      throw new BadRequestException('First name, last name and a valid date of birth are required for demographic verification.');
    }
    return { firstName: dto.firstName.trim(), lastName: dto.lastName.trim(), dob: dto.dob, ...(dto.gender ? { gender: dto.gender } : {}) };
  }

  private maskedIdentifier(payload: IdentityPayload) {
    if (payload.nin) return 'NIN ending ' + payload.nin.slice(-4);
    if (payload.bvn) return 'BVN ending ' + payload.bvn.slice(-4);
    if (payload.phone) return 'Phone ending ' + payload.phone.slice(-4);
    return 'Demographic details';
  }

  private async details(dto: CreateServiceOrderDto): Promise<Details> {
    if (dto.kind === 'AIRTIME') {
      if (!dto.network || !dto.phone || !dto.amount) throw new BadRequestException('Network, phone and amount are required.');
      return { network: dto.network, phone: dto.phone, amount: dto.amount, chargeNaira: airtimeCharge(dto.amount, await this.pricing.get()) };
    }
    if (dto.kind === 'DATA') {
      if (!dto.network || !dto.phone || !dto.planId) throw new BadRequestException('Network, phone and data plan are required.');
      const plan = (await this.ktech.plans(dto.network)).find(item => item.id === dto.planId);
      if (!plan) throw new BadRequestException('This data plan is unavailable.');
      if (plan.price === null || !Number.isFinite(plan.price) || plan.price <= 0) throw new ServiceUnavailableException('K-Tech has not provided a payable price for this data plan.');
      return { network: dto.network, phone: dto.phone, planId: plan.id, planName: plan.name, supplierPrice: plan.price, chargeNaira: dataCharge(plan.price, await this.pricing.get()) };
    }
    if (dto.kind === 'PIN') {
      if (!dto.examType || !dto.quantity) throw new BadRequestException('Exam board and quantity are required.');
      const item = (await this.ktech.examTokenPrices()).find(pin => pin.examType === dto.examType);
      if (!item || !item.isActive || item.inStock < dto.quantity) throw new BadRequestException('This result token is unavailable or out of stock.');
      const unitPrice = pinCharge(item.unitPrice, await this.pricing.get());
      return { examType: dto.examType, label: item.label, quantity: dto.quantity, unitPrice, supplierUnitPrice: item.unitPrice, service: item.service, chargeNaira: unitPrice * dto.quantity };
    }
    if (dto.kind === 'IDENTITY') {
      if (!dto.identityService) throw new BadRequestException('Choose a NIN or BVN verification service.');
      const prices = await this.pricing.getServicePrices();
      const product = this.ktech.identityProduct(dto.identityService, prices.identity);
      const payload = this.identityPayload(dto);
      return { service: product.code, identityService: product.code, label: product.label, identifierMasked: this.maskedIdentifier(payload),
        identityPayloadEncrypted: protectIdentity(payload), chargeNaira: product.priceNaira };
    }
    if (!dto.service || !dto.registrationNumber || !dto.candidateFullName?.trim() || !dto.examYear) {
      throw new BadRequestException('JAMB service, registration number, candidate name and exam year are required.');
    }
    if (dto.examYear > new Date().getFullYear() + 1) throw new BadRequestException('Enter a valid exam year.');
    const jambPrices = (await this.pricing.getServicePrices()).jamb;
    const chargeNaira = Number(jambPrices[dto.service]);
    if (!Number.isFinite(chargeNaira) || chargeNaira <= 0) throw new ServiceUnavailableException('The payable price for this JAMB service has not been configured yet.');
    return { service: dto.service, registrationNumber: dto.registrationNumber.toUpperCase(), candidateFullName: dto.candidateFullName.trim(), examYear: dto.examYear, chargeNaira };
  }

  async create(userId: string, dto: CreateServiceOrderDto) {
    if (!this.ktech.configured) throw new ServiceUnavailableException('K-Tech is not configured.');
    const existing = await this.db.serviceOrder.findUnique({ where: { userId_clientRequestId: { userId, clientRequestId: dto.clientRequestId } } });
    if (existing) {
      const match = this.matchRequest(existing, dto);
      return match.status === 'REVIEW' && !match.providerReference ? this.send(match) : match;
    }
    const details = await this.details(dto);
    try {
      const order = await this.db.serviceOrder.create({ data: { userId, clientRequestId: dto.clientRequestId, kind: dto.kind, details, status: 'PROCESSING' } });
      return this.send(order);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const duplicate = await this.db.serviceOrder.findUnique({ where: { userId_clientRequestId: { userId, clientRequestId: dto.clientRequestId } } });
        if (duplicate) {
          const match = this.matchRequest(duplicate, dto);
          return match.status === 'REVIEW' && !match.providerReference ? this.send(match) : match;
        }
      }
      throw error;
    }
  }

  private matchRequest(order: ServiceOrder, dto: CreateServiceOrderDto) {
    const d = order.details as Details;
    const same = order.kind === dto.kind && (dto.kind === 'JAMB'
      ? d.service === dto.service && d.registrationNumber === dto.registrationNumber?.toUpperCase() && d.candidateFullName === dto.candidateFullName?.trim() && d.examYear === dto.examYear
      : dto.kind === 'PIN' ? d.examType === dto.examType && d.quantity === dto.quantity
      : dto.kind === 'IDENTITY' ? d.identityService === dto.identityService && JSON.stringify(revealIdentity(d.identityPayloadEncrypted)) === JSON.stringify(this.identityPayload(dto))
      : d.network === dto.network && d.phone === dto.phone && (dto.kind === 'DATA' ? d.planId === dto.planId : d.amount === dto.amount));
    if (!same) throw new ConflictException('This request ID was already used for a different order.');
    return order;
  }

  mine(userId: string) {
    return this.db.serviceOrder.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }
  forStudent(order: ServiceOrder) {
    const { supplierPrice, supplierUnitPrice, identityPayloadEncrypted, ...details } = (order.details || {}) as Record<string, unknown>;
    let providerData: Prisma.JsonValue | null = order.providerData;
    const stored = providerData && typeof providerData === 'object' && !Array.isArray(providerData) ? providerData as Record<string, Prisma.JsonValue> : null;
    if (order.kind === 'IDENTITY' && typeof stored?.encryptedIdentityResult === 'string') {
      const result = revealJson(stored.encryptedIdentityResult);
      providerData = hidePdfData(result) as Prisma.JsonValue;
      return { ...order, details, providerData, hasVerificationSlip: !!result };
    }
    return { ...order, details, providerData };
  }
  async all() {
    const orders = await this.db.serviceOrder.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { user: { select: { name: true, email: true, phone: true } } } });
    // Keep purchased credentials and identity payloads out of the staff list response.
    return orders.map(({ providerData, ...order }) => ({ ...order,
      details: Object.fromEntries(Object.entries((order.details || {}) as Details).filter(([key]) => key !== 'identityPayloadEncrypted')) }));
  }
  private async order(id: string, userId?: string) {
    const order = await this.db.serviceOrder.findFirst({ where: { id, ...(userId ? { userId } : {}) } });
    if (!order) throw new NotFoundException('Order not found.');
    return order;
  }

  private async send(order: ServiceOrder) {
    const d = order.details as Details;
    const claimed = await this.db.serviceOrder.updateMany({ where: { id: order.id, status: 'REVIEW', providerReference: null }, data: { status: 'PROCESSING' } });
    if (order.status === 'REVIEW' && !claimed.count) return this.order(order.id);
    try {
      await this.wallet.chargeServiceOrder(order.userId, order.id, Number(d.chargeNaira));
    } catch (error) {
      await this.db.serviceOrder.update({ where: { id: order.id }, data: { status: 'DECLINED' } });
      throw error;
    }
    const providerKey = 'KTECH:' + order.id;
    const auditDetails = order.kind === 'IDENTITY'
      ? { service: d.identityService, label: d.label, identifierMasked: d.identifierMasked, chargeNaira: d.chargeNaira }
      : d;
    await this.commerce.begin({ provider: 'KTECH', productCode: this.productCode(order.kind), idempotencyKey: providerKey,
      serviceOrderId: order.id, request: { kind: order.kind, details: auditDetails } });
    await this.commerce.updateTransaction(providerKey, { status: ProviderTransactionStatus.SUBMITTED });
    try {
      const response = order.kind === 'PIN'
        ? await this.ktech.purchaseExamToken(order.id, d.examType as ExamType, d.quantity as number)
        : order.kind === 'DATA'
        ? await this.ktech.purchaseData(order.id, d.network as Network, d.planId as string, d.phone as string)
        : order.kind === 'AIRTIME'
          ? await this.ktech.purchaseAirtime(order.id, d.network as Network, d.phone as string, d.amount as number)
          : order.kind === 'IDENTITY'
            ? await this.ktech.purchaseIdentity(order.id, d.identityService as IdentityServiceCode, revealIdentity(d.identityPayloadEncrypted))
            : await this.ktech.submitJamb(order.id, d.service as JambService, d.registrationNumber as string, d.candidateFullName as string, d.examYear as number);
      const info = transactionInfo(response, order.kind === 'JAMB', order.kind === 'IDENTITY');
      await this.commerce.updateTransaction(providerKey, {
        status: info.status === 'COMPLETED' ? ProviderTransactionStatus.COMPLETED : info.status === 'DECLINED' ? ProviderTransactionStatus.FAILED : info.status === 'PENDING' ? ProviderTransactionStatus.PENDING : ProviderTransactionStatus.REVIEW,
        providerStatus: info.providerStatus, externalReference: info.reference, response: order.kind === 'IDENTITY' ? safeProviderResult(response) : response,
      });
      if (info.status === 'DECLINED') await this.wallet.settleServiceOrder(order.id, false, order.kind === 'IDENTITY' ? safeProviderResult(response) : response);
      else if (info.status === 'COMPLETED') await this.wallet.settleServiceOrder(order.id, true, order.kind === 'IDENTITY' ? safeProviderResult(response) : response);
      return await this.db.serviceOrder.update({ where: { id: order.id }, data: { status: info.status, providerReference: info.reference, providerStatus: info.providerStatus,
        ...(order.kind === 'PIN' ? { providerData: response as Prisma.InputJsonValue } : order.kind === 'IDENTITY' ? { providerData: { encryptedIdentityResult: protectJson(response) } as Prisma.InputJsonValue } : {}) } });
    } catch (error) {
      if (order.kind === 'IDENTITY' && error instanceof KtechApiError && error.status >= 400 && error.status < 500) {
        await this.commerce.updateTransaction(providerKey, { status: ProviderTransactionStatus.FAILED, providerStatus: String(error.status), errorMessage: 'K-Tech rejected this verification request.' });
        await this.wallet.settleServiceOrder(order.id, false, { status: 'rejected', httpStatus: error.status });
        return this.db.serviceOrder.update({ where: { id: order.id }, data: { status: 'DECLINED', providerStatus: String(error.status) } });
      }
      // An interrupted response can still mean the provider accepted the order.
      await this.commerce.updateTransaction(providerKey, { status: ProviderTransactionStatus.REVIEW, errorMessage: (error as Error).message });
      return this.db.serviceOrder.update({ where: { id: order.id }, data: { status: 'REVIEW' } });
    }
  }

  private productCode(kind: ServiceOrderKind) {
    if (kind === ServiceOrderKind.AIRTIME) return 'AIRTIME';
    if (kind === ServiceOrderKind.DATA) return 'DATA';
    if (kind === ServiceOrderKind.PIN) return 'EXAM_PIN';
    if (kind === ServiceOrderKind.IDENTITY) return 'IDENTITY_VERIFICATION';
    return 'JAMB_SERVICE';
  }

  async retry(id: string, userId: string) {
    const order = await this.order(id, userId);
    if (order.status !== 'REVIEW' || order.providerReference) return order;
    return this.send(order);
  }

  async refresh(id: string, userId?: string) {
    const order = await this.order(id, userId);
    if (!order.providerReference || !['PENDING', 'REVIEW'].includes(order.status)) return order;
    const response = order.kind === 'JAMB' ? await this.ktech.jambRequest(order.providerReference)
      : order.kind === 'IDENTITY' ? await this.ktech.verificationSlip(order.providerReference)
      : await this.ktech.transaction(order.providerReference);
    const info = transactionInfo(response, order.kind === 'JAMB', order.kind === 'IDENTITY');
    await this.commerce.updateTransaction('KTECH:' + order.id, {
      status: info.status === 'COMPLETED' ? ProviderTransactionStatus.COMPLETED : info.status === 'DECLINED' ? ProviderTransactionStatus.FAILED : info.status === 'PENDING' ? ProviderTransactionStatus.PENDING : ProviderTransactionStatus.REVIEW,
      providerStatus: info.providerStatus, externalReference: info.reference, response: order.kind === 'IDENTITY' ? safeProviderResult(response) : response,
    });
    // Retain the original reference when the status response omits it.
    const status: ServiceOrderStatus = info.status === 'REVIEW' ? order.status : info.status;
    // The held money moves with the order: refunded when the supplier declines, kept when it delivers.
    // Settle first, so a failure here leaves the order open and the student can check it again.
    if (status === 'DECLINED') await this.wallet.settleServiceOrder(order.id, false, order.kind === 'IDENTITY' ? safeProviderResult(response) : response);
    else if (status === 'COMPLETED') await this.wallet.settleServiceOrder(order.id, true, order.kind === 'IDENTITY' ? safeProviderResult(response) : response);
    return this.db.serviceOrder.update({ where: { id }, data: { status, providerStatus: info.providerStatus || order.providerStatus,
      ...(order.kind === 'IDENTITY' && status === 'COMPLETED' ? { providerData: { encryptedIdentityResult: protectJson(response) } as Prisma.InputJsonValue } : {}) } });
  }

  async verificationSlipDownload(id: string, userId: string) {
    const order = await this.order(id, userId);
    if (order.kind !== 'IDENTITY' || order.status !== 'COMPLETED') {
      throw new NotFoundException('A completed NIN/BVN verification slip is not available for this order yet.');
    }
    const stored = order.providerData && typeof order.providerData === 'object' && !Array.isArray(order.providerData)
      ? order.providerData as Record<string, Prisma.JsonValue> : null;
    let result = typeof stored?.encryptedIdentityResult === 'string' ? revealJson(stored.encryptedIdentityResult) : null;
    let buffer = result ? pdfBuffer(result) : null;
    if (!buffer) {
      if (order.providerReference) {
        try {
          const slipResult = await this.ktech.verificationSlip(order.providerReference);
          const providerPdf = pdfBuffer(slipResult);
          if (providerPdf) buffer = providerPdf;
          else result = slipResult;
          await this.db.serviceOrder.update({ where: { id: order.id }, data: { providerData: { encryptedIdentityResult: protectJson(slipResult) } as Prisma.InputJsonValue } });
        } catch (error) {
          if (!result) throw error;
        }
      }
    }
    const service = String((order.details as Details).identityService || '');
    const isBvn = service.startsWith('BVN_');
    const kind = isBvn ? 'bvn' : 'nin';
    if (!buffer && result) {
      const requestedTier = service.split('_').pop()?.toLowerCase();
      buffer = createVerificationSlipPdf({
        kind: isBvn ? 'BVN' : 'NIN',
        tier: ['premium', 'standard', 'regular', 'vnin'].includes(requestedTier || '') ? requestedTier : undefined,
        reference: order.providerReference,
        completedAt: order.updatedAt,
        providerResult: result,
      });
    }
    if (!buffer) throw new NotFoundException('K-Tech has not returned verification details for this slip yet. Refresh the order and try again.');
    return { buffer, filename: `${kind}-verification-slip-${order.id.slice(0, 8)}.pdf` };
  }

}
