export const PRICING_KEY = 'pricing';

export interface Pricing {
  airtimePercent: number;
  dataPercent: number;
  dataFlatNaira: number;
  pinFlatNaira: number;
  lessonCommissionPercent: number;
}

/** No markup until an administrator sets one. */
export const DEFAULT_PRICING: Pricing = { airtimePercent: 0, dataPercent: 0, dataFlatNaira: 0, pinFlatNaira: 0, lessonCommissionPercent: 0 };

// Work in kobo so floating point error cannot round a price up by a whole naira.
const ceilNaira = (naira: number) => Math.ceil(Math.round(naira * 100) / 100);

export const airtimeCharge = (amount: number, p: Pricing) => amount + ceilNaira((amount * p.airtimePercent) / 100);
export const dataCharge = (supplier: number, p: Pricing) =>
  p.dataPercent || p.dataFlatNaira ? ceilNaira(supplier + (supplier * p.dataPercent) / 100 + p.dataFlatNaira) : supplier;
export const pinCharge = (supplierUnit: number, p: Pricing) => supplierUnit + p.pinFlatNaira;
export const commissionKobo = (totalKobo: number, p: Pricing) => Math.floor((totalKobo * p.lessonCommissionPercent) / 100);
