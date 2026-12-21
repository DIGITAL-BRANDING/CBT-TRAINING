/** Normalises Nigerian numbers: 08031234567 -> +2348031234567. Other formats are kept as typed. */
export function normalizePhone(input: string): string {
  const p = input.replace(/[\s()-]/g, '');
  if (/^0\d{10}$/.test(p)) return '+234' + p.slice(1);
  if (/^234\d{10}$/.test(p)) return '+' + p;
  return p;
}
