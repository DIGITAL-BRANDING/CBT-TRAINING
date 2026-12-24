import { ConflictException } from '@nestjs/common';
import { Prisma, WalletTransactionStatus } from '@prisma/client';
import { postWalletMovement, reverseWalletMovement } from '../wallet/ledger';

// Every helper runs inside the caller's database transaction, so the money and the thing it pays for
// are saved together or not at all. The unique `reference` stops the same payment happening twice.
type Tx = Prisma.TransactionClient;

export async function debit(tx: Tx, userId: string, amountKobo: number, reference: string, description: string, status: WalletTransactionStatus) {
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) throw new ConflictException('The price is invalid.');
  const wallet = await tx.wallet.upsert({ where: { userId }, create: { userId }, update: {} });
  const debited = await tx.wallet.updateMany({ where: { id: wallet.id, balanceKobo: { gte: amountKobo } }, data: { balanceKobo: { decrement: amountKobo } } });
  if (!debited.count) throw new ConflictException('Your wallet balance is too low. Fund your wallet and try again.');
  const entry = await tx.walletTransaction.create({ data: { walletId: wallet.id, kind: 'SERVICE_PURCHASE', status, amountKobo, reference, description } });
  await postWalletMovement(tx, wallet.id, 'SERVICE_PURCHASE', amountKobo, reference, description, entry.id);
}

/** Marks a held payment as final. */
export async function capture(tx: Tx, reference: string) {
  await tx.walletTransaction.updateMany({ where: { reference, status: 'PROCESSING' }, data: { status: 'COMPLETED' } });
}

/** Returns a held payment to the payer. Safe to call twice. */
export async function refund(tx: Tx, reference: string) {
  const entry = await tx.walletTransaction.findUnique({ where: { reference } });
  if (!entry) return;
  const changed = await tx.walletTransaction.updateMany({ where: { id: entry.id, status: 'PROCESSING' }, data: { status: 'FAILED', description: entry.description + ' (refunded)' } });
  if (changed.count) {
    await tx.wallet.update({ where: { id: entry.walletId }, data: { balanceKobo: { increment: entry.amountKobo } } });
    await reverseWalletMovement(tx, entry.reference, entry.description + ' (ledger reversal)');
  }
}

export async function credit(tx: Tx, userId: string, amountKobo: number, reference: string, description: string) {
  if (amountKobo <= 0) return;
  const wallet = await tx.wallet.upsert({ where: { userId }, create: { userId }, update: {} });
  const entry = await tx.walletTransaction.create({ data: { walletId: wallet.id, kind: 'EARNING', status: 'COMPLETED', amountKobo, reference, description } });
  await tx.wallet.update({ where: { id: wallet.id }, data: { balanceKobo: { increment: amountKobo } } });
  await postWalletMovement(tx, wallet.id, 'EARNING', amountKobo, reference, description, entry.id);
}
