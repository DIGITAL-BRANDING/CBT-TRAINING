import { ConflictException } from '@nestjs/common';
import { LedgerAccountType, LedgerEntrySide, Prisma, WalletTransactionKind } from '@prisma/client';

export const LEDGER_ACCOUNTS = {
  CASH: 'SYSTEM_CASH',
  PROVIDER_PAYABLE: 'SYSTEM_PROVIDER_PAYABLE',
  PAYOUT_CLEARING: 'SYSTEM_PAYOUT_CLEARING',
  OPENING_EQUITY: 'SYSTEM_OPENING_EQUITY',
} as const;

type Tx = Prisma.TransactionClient;
type Line = { accountId: string; side: LedgerEntrySide; amountKobo: number };

const SYSTEM_ACCOUNT_DETAILS: Record<string, { name: string; type: LedgerAccountType }> = {
  [LEDGER_ACCOUNTS.CASH]: { name: 'Platform cash and settlement', type: LedgerAccountType.ASSET },
  [LEDGER_ACCOUNTS.PROVIDER_PAYABLE]: { name: 'Provider payable clearing', type: LedgerAccountType.LIABILITY },
  [LEDGER_ACCOUNTS.PAYOUT_CLEARING]: { name: 'Customer payout clearing', type: LedgerAccountType.LIABILITY },
  [LEDGER_ACCOUNTS.OPENING_EQUITY]: { name: 'Opening balance equity', type: LedgerAccountType.EQUITY },
};

export async function systemAccount(tx: Tx, code: string) {
  const details = SYSTEM_ACCOUNT_DETAILS[code];
  if (!details) throw new ConflictException('Unknown ledger system account.');
  return tx.ledgerAccount.upsert({ where: { code }, update: { name: details.name, type: details.type }, create: { code, name: details.name, type: details.type } });
}

export async function walletAccount(tx: Tx, walletId: string) {
  return tx.ledgerAccount.upsert({
    where: { walletId }, update: {},
    create: { walletId, code: 'WALLET:' + walletId, name: 'Customer wallet ' + walletId, type: LedgerAccountType.LIABILITY },
  });
}

export async function postLedger(tx: Tx, input: { reference: string; description: string; walletTransactionId?: string; metadata?: Prisma.InputJsonValue; lines: Line[] }) {
  const existing = await tx.ledgerTransaction.findUnique({ where: { reference: input.reference } });
  if (existing) return existing;
  if (!input.lines.length || input.lines.some(line => !Number.isSafeInteger(line.amountKobo) || line.amountKobo <= 0)) throw new ConflictException('Ledger amounts must be positive whole kobo values.');
  const debit = input.lines.filter(line => line.side === LedgerEntrySide.DEBIT).reduce((sum, line) => sum + line.amountKobo, 0);
  const credit = input.lines.filter(line => line.side === LedgerEntrySide.CREDIT).reduce((sum, line) => sum + line.amountKobo, 0);
  if (debit !== credit) throw new ConflictException('Ledger transaction is not balanced.');
  return tx.ledgerTransaction.create({ data: {
    reference: input.reference, description: input.description, walletTransactionId: input.walletTransactionId,
    ...(input.metadata ? { metadata: input.metadata } : {}),
    entries: { create: input.lines.map(line => ({ accountId: line.accountId, side: line.side, amountKobo: line.amountKobo })) },
  } });
}

/** Posts the accounting side of a balance-changing wallet transaction. */
export async function postWalletMovement(tx: Tx, walletId: string, kind: WalletTransactionKind, amountKobo: number, reference: string, description: string, walletTransactionId: string) {
  const wallet = await walletAccount(tx, walletId);
  const cash = await systemAccount(tx, LEDGER_ACCOUNTS.CASH);
  const provider = await systemAccount(tx, kind === WalletTransactionKind.PAYOUT ? LEDGER_ACCOUNTS.PAYOUT_CLEARING : LEDGER_ACCOUNTS.PROVIDER_PAYABLE);
  const walletReceives = kind === WalletTransactionKind.FUNDING || kind === WalletTransactionKind.EARNING;
  return postLedger(tx, {
    reference: 'LEDGER:' + reference, description, walletTransactionId,
    lines: walletReceives
      ? [{ accountId: cash.id, side: LedgerEntrySide.DEBIT, amountKobo }, { accountId: wallet.id, side: LedgerEntrySide.CREDIT, amountKobo }]
      : [{ accountId: wallet.id, side: LedgerEntrySide.DEBIT, amountKobo }, { accountId: provider.id, side: LedgerEntrySide.CREDIT, amountKobo }],
  });
}

/** A failed held payment is reversed with a new balanced transaction, never by editing history. */
export async function reverseWalletMovement(tx: Tx, originalReference: string, description: string) {
  const original = await tx.ledgerTransaction.findUnique({ where: { reference: 'LEDGER:' + originalReference }, include: { entries: true } });
  if (!original) return null;
  if (original.status === 'REVERSED') return original;
  const reversal = await postLedger(tx, {
    reference: 'LEDGER:REVERSAL:' + originalReference, description,
    lines: original.entries.map(entry => ({ accountId: entry.accountId, side: entry.side === LedgerEntrySide.DEBIT ? LedgerEntrySide.CREDIT : LedgerEntrySide.DEBIT, amountKobo: entry.amountKobo })),
  });
  await tx.ledgerTransaction.update({ where: { id: original.id }, data: { status: 'REVERSED' } });
  return reversal;
}

export async function walletLedgerBalance(tx: Tx, walletId: string) {
  const account = await tx.ledgerAccount.findUnique({ where: { walletId } });
  if (!account) return 0;
  const entries = await tx.ledgerEntry.groupBy({ by: ['side'], where: { accountId: account.id }, _sum: { amountKobo: true } });
  return entries.reduce((balance, row) => balance + (row.side === LedgerEntrySide.CREDIT ? 1 : -1) * (row._sum.amountKobo || 0), 0);
}
