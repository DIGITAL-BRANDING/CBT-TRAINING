import { Injectable } from '@nestjs/common';
import { createHash } from 'crypto';
import { Prisma, ProviderCode, ProviderTransactionStatus, ProviderWebhookStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type JsonObject = Record<string, unknown>;
type BeginInput = {
  provider: ProviderCode;
  productCode: string;
  idempotencyKey: string;
  request?: unknown;
  serviceOrderId?: string;
};

function object(value: unknown): JsonObject {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : {};
}

function json(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

@Injectable()
export class CommerceService {
  constructor(private readonly db: PrismaService) {}

  private providerDetails(code: ProviderCode) {
    if (code === ProviderCode.KTECH) return { name: 'K-Tech Solutions', baseUrl: 'https://k-tech.com.ng/api/v1' };
    if (code === ProviderCode.ALOC) return { name: 'ALOC Station', baseUrl: process.env.ALOC_API_BASE_URL || 'https://dev.aloc.com.ng/api/v1' };
    return { name: 'KatPay', baseUrl: null };
  }

  private async provider(code: ProviderCode) {
    const details = this.providerDetails(code);
    return this.db.provider.upsert({
      where: { code },
      update: { name: details.name, baseUrl: details.baseUrl, active: true },
      create: { code, name: details.name, baseUrl: details.baseUrl },
    });
  }

  /** Creates one idempotent provider attempt for a ServiceOrder or wallet operation. */
  async begin(input: BeginInput) {
    const existing = await this.db.providerTransaction.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) return existing;
    const provider = await this.provider(input.provider);
    const product = await this.db.commerceProduct.findUnique({ where: { code: input.productCode } });
    try {
      return await this.db.providerTransaction.create({ data: {
        providerId: provider.id,
        ...(product ? { productId: product.id } : {}),
        ...(input.serviceOrderId ? { serviceOrderId: input.serviceOrderId } : {}),
        idempotencyKey: input.idempotencyKey,
        status: ProviderTransactionStatus.CREATED,
        ...(input.request !== undefined ? { request: json(input.request) } : {}),
      } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return this.db.providerTransaction.findUniqueOrThrow({ where: { idempotencyKey: input.idempotencyKey } });
      }
      throw error;
    }
  }

  async updateTransaction(idempotencyKey: string, input: {
    status: ProviderTransactionStatus;
    providerStatus?: string | null;
    externalReference?: string | null;
    response?: unknown;
    errorMessage?: string | null;
  }) {
    const existing = await this.db.providerTransaction.findUnique({ where: { idempotencyKey } });
    if (!existing) return null;
    return this.db.providerTransaction.update({ where: { id: existing.id }, data: {
      status: input.status,
      ...(input.providerStatus !== undefined ? { providerStatus: input.providerStatus } : {}),
      ...(input.externalReference !== undefined ? { externalReference: input.externalReference } : {}),
      ...(input.response !== undefined ? { response: json(input.response) } : {}),
      ...(input.errorMessage !== undefined ? { errorMessage: input.errorMessage } : {}),
    } });
  }

  async receiveWebhook(providerCode: ProviderCode, body: unknown) {
    const raw = JSON.stringify(body ?? null) || 'null';
    const row = object(body);
    const eventId = text(row.event_id ?? row.eventId ?? row.id) || createHash('sha256').update(raw).digest('hex');
    const eventType = text(row.event_type ?? row.eventType);
    const provider = await this.provider(providerCode);
    const existing = await this.db.providerWebhookEvent.findUnique({ where: { providerId_eventId: { providerId: provider.id, eventId } } });
    if (existing) return { id: existing.id, duplicate: true };
    try {
      const event = await this.db.providerWebhookEvent.create({ data: {
        providerId: provider.id, eventId, eventType, status: ProviderWebhookStatus.RECEIVED, payload: json(body),
      } });
      return { id: event.id, duplicate: false };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const event = await this.db.providerWebhookEvent.findUniqueOrThrow({ where: { providerId_eventId: { providerId: provider.id, eventId } } });
        return { id: event.id, duplicate: true };
      }
      throw error;
    }
  }

  async finishWebhook(id: string, status: ProviderWebhookStatus, errorMessage?: string) {
    return this.db.providerWebhookEvent.update({ where: { id }, data: {
      status, processedAt: new Date(), ...(errorMessage ? { errorMessage } : {}),
    } });
  }
}
