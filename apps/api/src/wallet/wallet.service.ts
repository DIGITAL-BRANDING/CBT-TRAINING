import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, WalletTransactionStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/auth.decorators';
import { FundWalletDto, WalletPayoutDto } from './wallet.dto';
import { KatpayService } from './katpay.service';

type KatpayAccount = { account_number: string; account_name: string; bank_name: string; provider_reference?: string; status?: string };
function dataOf(result: unknown) { return (result as { data?: Record<string, unknown> })?.data ?? {}; }
function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('234')) return '+' + digits;
  if (digits.startsWith('0')) return '+234' + digits.slice(1);
  return '+' + digits;
}

@Injectable()
export class WalletService {
  constructor(private readonly db: PrismaService, private readonly katpay: KatpayService) {}

  private async userWallet(userId: string) {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, phone: true } });
    if (!user) throw new NotFoundException('User not found.');
    const wallet = await this.db.wallet.upsert({ where: { userId }, create: { userId }, update: {} });
    if (!wallet.katpayAccounts && this.katpay.configured) {
      if (!user.email || !user.phone) throw new BadRequestException('Add an email address and phone number to your profile to create your KatPay account numbers.');
      const response = await this.katpay.createVirtualAccounts({ name: user.name, email: user.email, phoneNumber: normalizePhone(user.phone) });
      const data = dataOf(response);
      const accounts = Array.isArray(data.accounts) ? data.accounts : [data];
      if (!accounts.length) throw new ServiceUnavailableException('KatPay did not return any account numbers.');
      return this.db.wallet.update({ where: { id: wallet.id }, data: { katpayAccounts: accounts as Prisma.InputJsonValue } });
    }
    return wallet;
  }

  async overview(userId: string) {
    const wallet = await this.userWallet(userId);
    const transactions = await this.db.walletTransaction.findMany({ where: { walletId: wallet.id }, orderBy: { createdAt: 'desc' }, take: 30 });
    return { balanceKobo: wallet.balanceKobo, balanceNaira: wallet.balanceKobo / 100,
      accounts: (wallet.katpayAccounts as unknown as KatpayAccount[] | null) || [], transactions,
      katpayConfigured: this.katpay.configured };
  }

  async banks() { return this.katpay.banks(); }

  async chargeServiceOrder(userId: string, orderId: string, amountNaira: number) {
    const amountKobo = Math.round(amountNaira * 100);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) throw new BadRequestException('The service price is invalid.');
    const reference = 'KCB-SVC-' + orderId;
    return this.db.$transaction(async tx => {
      const existing = await tx.walletTransaction.findUnique({ where: { reference } });
      if (existing) return existing;
      const wallet = await tx.wallet.upsert({ where: { userId }, create: { userId }, update: {} });
      const debited = await tx.wallet.updateMany({ where: { id: wallet.id, balanceKobo: { gte: amountKobo } }, data: { balanceKobo: { decrement: amountKobo } } });
      if (!debited.count) throw new ConflictException('Your wallet balance is too low for this service. Fund your wallet and try again.');
      return tx.walletTransaction.create({ data: { walletId: wallet.id, kind: 'SERVICE_PURCHASE', amountKobo, reference,
        description: 'K-Tech service order ' + orderId, status: 'PROCESSING', details: { orderId } } });
    });
  }

  async settleServiceOrder(orderId: string, succeeded: boolean, providerDetails?: unknown) {
    const reference = 'KCB-SVC-' + orderId;
    return this.db.$transaction(async tx => {
      const entry = await tx.walletTransaction.findUnique({ where: { reference } });
      if (!entry || entry.status === 'COMPLETED' || entry.status === 'FAILED') return entry;
      if (succeeded) return tx.walletTransaction.update({ where: { id: entry.id }, data: { status: 'COMPLETED',
        ...(providerDetails ? { details: providerDetails as Prisma.InputJsonValue } : {}) } });
      const refunded = await tx.walletTransaction.updateMany({ where: { id: entry.id, status: 'PROCESSING' }, data: { status: 'FAILED',
        ...(providerDetails ? { details: providerDetails as Prisma.InputJsonValue } : {}) } });
      if (refunded.count) await tx.wallet.update({ where: { id: entry.walletId }, data: { balanceKobo: { increment: entry.amountKobo } } });
      return tx.walletTransaction.findUnique({ where: { id: entry.id } });
    });
  }

  async fund(userId: string, dto: FundWalletDto) {
    if (!this.katpay.configured) throw new ServiceUnavailableException('KatPay is not configured.');
    const wallet = await this.userWallet(userId);
    const user = await this.db.user.findUniqueOrThrow({ where: { id: userId }, select: { name: true, email: true, phone: true } });
    if (!user.email) throw new BadRequestException('Add an email address to your profile before funding your wallet.');
    const reference = 'KCB-FUND-' + randomUUID();
    const entry = await this.db.walletTransaction.create({ data: { walletId: wallet.id, kind: 'FUNDING', amountKobo: dto.amountNaira * 100,
      reference, description: 'KatPay transfer wallet funding', status: 'PROCESSING' } });
    try {
      const callbackUrl = process.env.KATPAY_CALLBACK_URL;
      if (!callbackUrl) throw new ServiceUnavailableException('KATPAY_CALLBACK_URL is not configured on the API.');
      const response = await this.katpay.createTransferPayment({ amount: dto.amountNaira, name: user.name, email: user.email,
        phone: user.phone ? normalizePhone(user.phone) : undefined, reference, callbackUrl });
      const data = dataOf(response);
      return this.db.walletTransaction.update({ where: { id: entry.id }, data: {
        providerReference: typeof data.uuid === 'string' ? data.uuid : null, status: 'PENDING', details: response as Prisma.InputJsonValue,
      } });
    } catch (error) {
      await this.db.walletTransaction.update({ where: { id: entry.id }, data: { status: 'REVIEW', details: { note: 'KatPay funding initiation needs status reconciliation.' } } });
      throw error;
    }
  }

  async verifyFunding(userId: string, reference: string) {
    const wallet = await this.userWallet(userId);
    const entry = await this.db.walletTransaction.findFirst({ where: { walletId: wallet.id, reference, kind: 'FUNDING' } });
    if (!entry) throw new NotFoundException('Wallet funding request not found.');
    if (!['PENDING', 'PROCESSING', 'REVIEW'].includes(entry.status)) return entry;
    const response = await this.katpay.verifyTransfer(entry.reference);
    const data = dataOf(response);
    const providerStatus = String(data.status || '').toLowerCase();
    if (providerStatus === 'completed') {
      const receivedNaira = Number(data.amount_received ?? data.amount ?? 0);
      if (!Number.isFinite(receivedNaira) || receivedNaira < 100) throw new ConflictException('KatPay returned an invalid paid amount.');
      return this.db.$transaction(async tx => {
        const changed = await tx.walletTransaction.updateMany({ where: { id: entry.id, status: { in: ['PENDING', 'PROCESSING'] } },
          data: { status: 'COMPLETED', amountKobo: Math.round(receivedNaira * 100), details: response as Prisma.InputJsonValue } });
        if (changed.count) await tx.wallet.update({ where: { id: wallet.id }, data: { balanceKobo: { increment: Math.round(receivedNaira * 100) } } });
        return tx.walletTransaction.findUniqueOrThrow({ where: { id: entry.id } });
      });
    }
    if (['expired', 'cancelled', 'canceled', 'failed'].includes(providerStatus)) {
      await this.db.walletTransaction.updateMany({ where: { id: entry.id, status: { in: ['PENDING', 'PROCESSING'] } },
        data: { status: 'FAILED', details: response as Prisma.InputJsonValue } });
    }
    return this.db.walletTransaction.findUniqueOrThrow({ where: { id: entry.id } });
  }

  async payout(userId: string, dto: WalletPayoutDto) {
    const wallet = await this.userWallet(userId);
    if (dto.amountKobo % 100 !== 0) throw new BadRequestException('Transfer amount must be a whole number of naira.');
    const reference = 'KCB-PAY-' + randomUUID();
    const entry = await this.db.$transaction(async tx => {
      const debited = await tx.wallet.updateMany({ where: { id: wallet.id, balanceKobo: { gte: dto.amountKobo } }, data: { balanceKobo: { decrement: dto.amountKobo } } });
      if (!debited.count) throw new ConflictException('Your wallet balance is too low for this transfer.');
      return tx.walletTransaction.create({ data: { walletId: wallet.id, kind: 'PAYOUT', amountKobo: dto.amountKobo, reference,
        description: 'Bank transfer to ' + dto.accountNumber, status: 'PROCESSING', providerReference: reference,
        details: { bankCode: dto.bankCode, accountNumber: dto.accountNumber, accountName: dto.accountName } } });
    });
    try {
      const response = await this.katpay.createPayout({ amount: dto.amountKobo / 100, bankCode: dto.bankCode,
        accountNumber: dto.accountNumber, accountName: dto.accountName, reference });
      const data = dataOf(response);
      const state = String(data.status || (response as { status?: string }).status || 'processing').toLowerCase();
      if (state === 'failed') return this.refundFailedPayout(entry.id, response);
      return this.db.walletTransaction.update({ where: { id: entry.id }, data: {
        status: state === 'completed' ? 'COMPLETED' : 'PENDING', providerReference: typeof data.reference === 'string' ? data.reference : reference,
        details: response as Prisma.InputJsonValue,
      } });
    } catch (error) {
      await this.db.walletTransaction.update({ where: { id: entry.id }, data: { status: 'REVIEW' } });
      throw error;
    }
  }

  async refreshPayout(userId: string, reference: string) {
    const wallet = await this.userWallet(userId);
    const entry = await this.db.walletTransaction.findFirst({ where: { walletId: wallet.id, reference, kind: 'PAYOUT' } });
    if (!entry) throw new NotFoundException('Transfer not found.');
    if (!entry.providerReference || !['PENDING', 'PROCESSING', 'REVIEW'].includes(entry.status)) return entry;
    const response = await this.katpay.payoutStatus(entry.providerReference);
    const status = String(dataOf(response).status || '').toLowerCase();
    if (status === 'failed') return this.refundFailedPayout(entry.id, response);
    if (status === 'completed') return this.db.walletTransaction.update({ where: { id: entry.id }, data: { status: 'COMPLETED', details: response as Prisma.InputJsonValue } });
    return entry;
  }

  private async refundFailedPayout(id: string, response: unknown) {
    return this.db.$transaction(async tx => {
      const entry = await tx.walletTransaction.findUniqueOrThrow({ where: { id } });
      const updated = await tx.walletTransaction.updateMany({ where: { id, status: { in: ['PROCESSING', 'PENDING', 'REVIEW'] } }, data: { status: 'FAILED', details: response as Prisma.InputJsonValue } });
      if (updated.count) await tx.wallet.update({ where: { id: entry.walletId }, data: { balanceKobo: { increment: entry.amountKobo } } });
      return tx.walletTransaction.findUniqueOrThrow({ where: { id } });
    });
  }
}
