export function batches<T>(items: T[], size = 200): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new Error('Batch size must be a positive integer.');
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) result.push(items.slice(i, i + size));
  return result;
}
export function sameEdit(current: { clientUpdatedAt: string } | undefined, sent: { clientUpdatedAt: string }): boolean {
  return current?.clientUpdatedAt === sent.clientUpdatedAt;
}
export function nextUpdatedAt(now: number, previous?: string): string {
  const last = previous ? Date.parse(previous) : NaN;
  return new Date(Number.isFinite(last) ? Math.max(now, last + 1) : now).toISOString();
}
