import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IDENTITY_SERVICE_CODES, JAMB_SERVICES } from '../student-services/ktech.service';
import { DEFAULT_PRICING, Pricing, PRICING_KEY } from './pricing';

const SERVICE_PRICES_KEY = 'service-prices';
type ServicePriceMaps = { jamb: Record<string, number>; identity: Record<string, number> };

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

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

  private environmentPrices(name: string): Record<string, unknown> {
    try { return record(JSON.parse(process.env[name] || '{}')); }
    catch { throw new ServiceUnavailableException(name + ' must be valid JSON.'); }
  }

  async getServicePrices(): Promise<ServicePriceMaps> {
    const [row] = await Promise.all([this.db.platformSetting.findUnique({ where: { key: SERVICE_PRICES_KEY } })]);
    const stored = record(row?.value);
    const defaults = {
      jamb: this.environmentPrices('KTECH_JAMB_PRICES'),
      identity: this.environmentPrices('KTECH_IDENTITY_PRICES_NAIRA'),
    };
    const build = (keys: readonly string[], fallback: Record<string, unknown>, saved: unknown) => Object.fromEntries(keys.map(key => {
      const raw = record(saved)[key] ?? fallback[key] ?? 0;
      const amount = Number(raw);
      return [key, Number.isFinite(amount) && amount >= 0 ? amount : 0];
    }));
    return {
      jamb: build(JAMB_SERVICES, defaults.jamb, stored.jamb),
      identity: build(IDENTITY_SERVICE_CODES, defaults.identity, stored.identity),
    };
  }

  private checkedPrices(value: unknown, keys: readonly string[], label: string) {
    const input = record(value);
    const unknown = Object.keys(input).filter(key => !keys.includes(key));
    if (unknown.length) throw new BadRequestException('Unknown ' + label + ' service: ' + unknown.join(', '));
    const result: Record<string, number> = {};
    for (const key of keys) {
      if (input[key] === undefined) continue;
      const price = Number(input[key]);
      if (!Number.isFinite(price) || price < 0 || price > 10_000_000) throw new BadRequestException('Enter a valid naira price for ' + key + ' (0 to 10,000,000).');
      result[key] = price;
    }
    return result;
  }

  async saveAll(pricing: Pricing, jambPrices: unknown, identityPrices: unknown) {
    const [current, jamb, identity] = await Promise.all([
      this.getServicePrices(),
      Promise.resolve(this.checkedPrices(jambPrices, JAMB_SERVICES, 'JAMB')),
      Promise.resolve(this.checkedPrices(identityPrices, IDENTITY_SERVICE_CODES, 'identity')),
    ]);
    const servicePrices: ServicePriceMaps = {
      jamb: { ...current.jamb, ...jamb },
      identity: { ...current.identity, ...identity },
    };
    const pricingValue = { ...pricing } as unknown as Prisma.InputJsonValue;
    await this.db.$transaction([
      this.db.platformSetting.upsert({ where: { key: PRICING_KEY }, create: { key: PRICING_KEY, value: pricingValue }, update: { value: pricingValue } }),
      this.db.platformSetting.upsert({ where: { key: SERVICE_PRICES_KEY }, create: { key: SERVICE_PRICES_KEY, value: servicePrices as unknown as Prisma.InputJsonValue }, update: { value: servicePrices as unknown as Prisma.InputJsonValue } }),
    ]);
    return { pricing: await this.get(), servicePrices };
  }
}
