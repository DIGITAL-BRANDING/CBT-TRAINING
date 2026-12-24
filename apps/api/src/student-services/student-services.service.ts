import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, ProviderTransactionStatus, ServiceOrder, ServiceOrderKind, ServiceOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ExamType, JambService, KtechService, Network, transactionInfo } from './ktech.service';
import { CreateServiceOrderDto } from './student-services.dto';
import { WalletService } from '../wallet/wallet.service';
import { PricingService } from '../pricing/pricing.service';
import { airtimeCharge, dataCharge, pinCharge } from '../pricing/pricing';
import { CommerceService } from '../commerce/commerce.service';

type Details = Record<string, string | number | null>;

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

  availability() {
    return { configured: this.ktech.configured, fulfilmentEnabled: this.ktech.fulfilmentEnabled, examPins: this.ktech.configured, electricity: false };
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
    if (!dto.service || !dto.registrationNumber || !dto.candidateFullName?.trim() || !dto.examYear) {
      throw new BadRequestException('JAMB service, registration number, candidate name and exam year are required.');
    }
    if (dto.examYear > new Date().getFullYear() + 1) throw new BadRequestException('Enter a valid exam year.');
    let jambPrices: Record<string, number> = {};
    try { jambPrices = JSON.parse(process.env.KTECH_JAMB_PRICES || '{}') as Record<string, number>; } catch { throw new ServiceUnavailableException('KTECH_JAMB_PRICES must be valid JSON.'); }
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
      : d.network === dto.network && d.phone === dto.phone && (dto.kind === 'DATA' ? d.planId === dto.planId : d.amount === dto.amount));
    if (!same) throw new ConflictException('This request ID was already used for a different order.');
    return order;
  }

  mine(userId: string) {
    return this.db.serviceOrder.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }
  async all() {
    const orders = await this.db.serviceOrder.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { user: { select: { name: true, email: true, phone: true } } } });
    // providerData holds the PINs a student paid for; staff do not need them to follow an order.
    return orders.map(({ providerData, ...order }) => order);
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
    await this.commerce.begin({ provider: 'KTECH', productCode: this.productCode(order.kind), idempotencyKey: providerKey,
      serviceOrderId: order.id, request: { kind: order.kind, details: d } });
    await this.commerce.updateTransaction(providerKey, { status: ProviderTransactionStatus.SUBMITTED });
    try {
      const response = order.kind === 'PIN'
        ? await this.ktech.purchaseExamToken(order.id, d.examType as ExamType, d.quantity as number)
        : order.kind === 'DATA'
        ? await this.ktech.purchaseData(order.id, d.network as Network, d.planId as string, d.phone as string)
        : order.kind === 'AIRTIME'
          ? await this.ktech.purchaseAirtime(order.id, d.network as Network, d.phone as string, d.amount as number)
          : await this.ktech.submitJamb(order.id, d.service as JambService, d.registrationNumber as string, d.candidateFullName as string, d.examYear as number);
      const info = transactionInfo(response, order.kind === 'JAMB');
      await this.commerce.updateTransaction(providerKey, {
        status: info.status === 'COMPLETED' ? ProviderTransactionStatus.COMPLETED : info.status === 'DECLINED' ? ProviderTransactionStatus.FAILED : info.status === 'PENDING' ? ProviderTransactionStatus.PENDING : ProviderTransactionStatus.REVIEW,
        providerStatus: info.providerStatus, externalReference: info.reference, response,
      });
      if (info.status === 'DECLINED') await this.wallet.settleServiceOrder(order.id, false, response);
      else if (info.status === 'COMPLETED') await this.wallet.settleServiceOrder(order.id, true, response);
      return await this.db.serviceOrder.update({ where: { id: order.id }, data: { status: info.status, providerReference: info.reference, providerStatus: info.providerStatus,
        ...(order.kind === 'PIN' ? { providerData: response as Prisma.InputJsonValue } : {}) } });
    } catch (error) {
      // An interrupted response can still mean the provider accepted the order.
      await this.commerce.updateTransaction(providerKey, { status: ProviderTransactionStatus.REVIEW, errorMessage: (error as Error).message });
      return this.db.serviceOrder.update({ where: { id: order.id }, data: { status: 'REVIEW' } });
    }
  }

  private productCode(kind: ServiceOrderKind) {
    if (kind === ServiceOrderKind.AIRTIME) return 'AIRTIME';
    if (kind === ServiceOrderKind.DATA) return 'DATA';
    if (kind === ServiceOrderKind.PIN) return 'EXAM_PIN';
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
    const response = order.kind === 'JAMB' ? await this.ktech.jambRequest(order.providerReference) : await this.ktech.transaction(order.providerReference);
    const info = transactionInfo(response, order.kind === 'JAMB');
    await this.commerce.updateTransaction('KTECH:' + order.id, {
      status: info.status === 'COMPLETED' ? ProviderTransactionStatus.COMPLETED : info.status === 'DECLINED' ? ProviderTransactionStatus.FAILED : info.status === 'PENDING' ? ProviderTransactionStatus.PENDING : ProviderTransactionStatus.REVIEW,
      providerStatus: info.providerStatus, externalReference: info.reference, response,
    });
    // Retain the original reference when the status response omits it.
    const status: ServiceOrderStatus = info.status === 'REVIEW' ? order.status : info.status;
    // The held money moves with the order: refunded when the supplier declines, kept when it delivers.
    // Settle first, so a failure here leaves the order open and the student can check it again.
    if (status === 'DECLINED') await this.wallet.settleServiceOrder(order.id, false, response);
    else if (status === 'COMPLETED') await this.wallet.settleServiceOrder(order.id, true, response);
    return this.db.serviceOrder.update({ where: { id }, data: { status, providerStatus: info.providerStatus || order.providerStatus } });
  }

}
