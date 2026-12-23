import { airtimeCharge, commissionKobo, dataCharge, DEFAULT_PRICING, pinCharge } from './pricing';

describe('pricing', () => {
  it('leaves supplier prices unchanged by default', () => {
    expect(airtimeCharge(500, DEFAULT_PRICING)).toBe(500);
    expect(dataCharge(299.5, DEFAULT_PRICING)).toBe(299.5);
    expect(pinCharge(3400, DEFAULT_PRICING)).toBe(3400);
  });
  it('adds markups and rounds up to a whole naira', () => {
    const p = { ...DEFAULT_PRICING, airtimePercent: 2, dataPercent: 10, dataFlatNaira: 20, pinFlatNaira: 200 };
    expect(airtimeCharge(150, p)).toBe(153);
    expect(dataCharge(1000, p)).toBe(1120);
    expect(dataCharge(255, p)).toBe(301);
    expect(pinCharge(3400, p)).toBe(3600);
  });
  it('rounds commission down in the teacher’s favour', () => {
    expect(commissionKobo(1005, { ...DEFAULT_PRICING, lessonCommissionPercent: 10 })).toBe(100);
  });
});
