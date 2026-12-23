import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DEFAULT_PRICING, Pricing, PRICING_KEY } from './pricing';

@Injectable()
export class PricingService {
  constructor(private readonly db: PrismaService) {}

  async get(): Promise<Pricing> {
    const row = await this.db.platformSetting.findUnique({ where: { key: PRICING_KEY } });
    return { ...DEFAULT_PRICING, ...((row?.value as Partial<Pricing> | undefined) || {}) };
  }

  async save(pricing: Pricing) {
    const value = { ...pricing } as unknown as Prisma.InputJsonValue;
    await this.db.platformSetting.upsert({ where: { key: PRICING_KEY }, create: { key: PRICING_KEY, value }, update: { value } });
    return this.get();
  }
}
