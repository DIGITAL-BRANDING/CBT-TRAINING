import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, ServiceOrder, ServiceOrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { JambService, KtechService, Network, transactionInfo } from './ktech.service';
import { ConfirmPaymentDto, CreateServiceOrderDto } from './student-services.dto';

type Details = Record<string, string | number | null>;

@Injectable()
export class StudentServicesService {
  constructor(private db: PrismaService, private ktech: KtechService) {}

  availability() {
    return { configured: this.ktech.configured, fulfilmentEnabled: this.ktech.fulfilmentEnabled, examPins: false, electricity: false };
  }

  private async details(dto: CreateServiceOrderDto): Promise<Details> {
    if (dto.kind === 'AIRTIME') {
      if (!dto.network || !dto.phone || !dto.amount) throw new BadRequestException('Network, phone and amount are required.');
      return { network: dto.network, phone: dto.phone, amount: dto.amount };
    }
    if (dto.kind === 'DATA') {
      if (!dto.network || !dto.phone || !dto.planId) throw new BadRequestException('Network, phone and data plan are required.');
      const plan = (await this.ktech.plans(dto.network)).find(item => item.id === dto.planId);
      if (!plan) throw new BadRequestException('This data plan is unavailable.');
      return { network: dto.network, phone: dto.phone, planId: plan.id, planName: plan.name, supplierPrice: plan.price };
    }
    if (!dto.service || !dto.registrationNumber || !dto.candidateFullName?.trim() || !dto.examYear) {
      throw new BadRequestException('JAMB service, registration number, candidate name and exam year are required.');
    }
    if (dto.examYear > new Date().getFullYear() + 1) throw new BadRequestException('Enter a valid exam year.');
    return { service: dto.service, registrationNumber: dto.registrationNumber.toUpperCase(), candidateFullName: dto.candidateFullName.trim(), examYear: dto.examYear };
  }

  async create(userId: string, dto: CreateServiceOrderDto) {
    if (!this.ktech.configured) throw new ServiceUnavailableException('K-Tech is not configured.');
    const existing = await this.db.serviceOrder.findUnique({ where: { userId_clientRequestId: { userId, clientRequestId: dto.clientRequestId } } });
    if (existing) return this.matchRequest(existing, dto);
    const details = await this.details(dto);
    try {
      return await this.db.serviceOrder.create({ data: { userId, clientRequestId: dto.clientRequestId, kind: dto.kind, details } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const duplicate = await this.db.serviceOrder.findUnique({ where: { userId_clientRequestId: { userId, clientRequestId: dto.clientRequestId } } });
        if (duplicate) return this.matchRequest(duplicate, dto);
      }
      throw error;
    }
  }

  private matchRequest(order: ServiceOrder, dto: CreateServiceOrderDto) {
    const d = order.details as Details;
    const same = order.kind === dto.kind && (dto.kind === 'JAMB'
      ? d.service === dto.service && d.registrationNumber === dto.registrationNumber?.toUpperCase() && d.candidateFullName === dto.candidateFullName?.trim() && d.examYear === dto.examYear
      : d.network === dto.network && d.phone === dto.phone && (dto.kind === 'DATA' ? d.planId === dto.planId : d.amount === dto.amount));
    if (!same) throw new ConflictException('This request ID was already used for a different order.');
    return order;
  }

  mine(userId: string) {
    return this.db.serviceOrder.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }
  all() {
    return this.db.serviceOrder.findMany({ orderBy: { createdAt: 'desc' }, take: 100, include: { user: { select: { name: true, email: true, phone: true } } } });
  }
  private async order(id: string, userId?: string) {
    const order = await this.db.serviceOrder.findFirst({ where: { id, ...(userId ? { userId } : {}) } });
    if (!order) throw new NotFoundException('Order not found.');
    return order;
  }

  async confirmAndSend(id: string, payment: ConfirmPaymentDto) {
    if (!this.ktech.fulfilmentEnabled) throw new ServiceUnavailableException('K-Tech fulfilment is disabled.');
    const order = await this.order(id);
    const retry = order.status === 'REVIEW' && !order.providerReference && !!order.paymentReference;
    if (order.status !== 'AWAITING_PAYMENT' && !retry) throw new ConflictException('This order has already been handled.');
    const d = order.details as Details;
    if (order.kind === 'DATA') {
      const plan = (await this.ktech.plans(d.network as Network)).find(p => p.id === d.planId);
      if (!plan || plan.price !== d.supplierPrice) throw new ConflictException('The data plan changed. Review the order before sending.');
    }
    try {
      const claimed = await this.db.serviceOrder.updateMany({ where: { id, status: retry ? 'REVIEW' : 'AWAITING_PAYMENT' }, data: {
        status: 'PROCESSING', ...(retry ? {} : { paymentReference: payment.paymentReference.trim(), paidAmountKobo: payment.paidAmountKobo }),
      } });
      if (!claimed.count) throw new ConflictException('This order is already being processed.');
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('This payment reference has already been recorded.');
      throw error;
    }
    try {
      const response = order.kind === 'DATA'
        ? await this.ktech.purchaseData(id, d.network as Network, d.planId as string, d.phone as string)
        : order.kind === 'AIRTIME'
          ? await this.ktech.purchaseAirtime(id, d.network as Network, d.phone as string, d.amount as number)
          : await this.ktech.submitJamb(id, d.service as JambService, d.registrationNumber as string, d.candidateFullName as string, d.examYear as number);
      const info = transactionInfo(response, order.kind === 'JAMB');
      return await this.db.serviceOrder.update({ where: { id }, data: { status: info.status, providerReference: info.reference, providerStatus: info.providerStatus } });
    } catch {
      // An interrupted response can still mean the provider accepted the order.
      return this.db.serviceOrder.update({ where: { id }, data: { status: 'REVIEW' } });
    }
  }

  async refresh(id: string, userId?: string) {
    const order = await this.order(id, userId);
    if (!order.providerReference || !['PENDING', 'REVIEW'].includes(order.status)) return order;
    const response = order.kind === 'JAMB' ? await this.ktech.jambRequest(order.providerReference) : await this.ktech.transaction(order.providerReference);
    const info = transactionInfo(response, order.kind === 'JAMB');
    // Retain the original reference when the status response omits it.
    const status: ServiceOrderStatus = info.status === 'REVIEW' ? order.status : info.status;
    return this.db.serviceOrder.update({ where: { id }, data: { status, providerStatus: info.providerStatus || order.providerStatus } });
  }

  async decline(id: string) {
    await this.order(id);
    const result = await this.db.serviceOrder.updateMany({ where: { id, status: 'AWAITING_PAYMENT' }, data: { status: 'DECLINED' } });
    if (!result.count) throw new ConflictException('Only an unpaid request can be declined here.');
    return this.order(id);
  }
}
