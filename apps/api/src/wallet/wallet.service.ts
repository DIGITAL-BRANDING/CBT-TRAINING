import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, WalletTransaction, WalletTransactionStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../common/auth.decorators';
import { FundWalletDto, WalletPayoutDto } from './wallet.dto';
import { KatpayService } from './katpay.service';
import { extractCandidates, extractVirtualAccountPayment } from './katpay-callback.util';
import { postWalletMovement, reverseWalletMovement, walletLedgerBalance } from './ledger';
import { CommerceService } from '../commerce/commerce.service';

type KatpayAccount = { account_number: string; account_name: string; bank_name: string; provider_reference?: string; status?: string };
function dataOf(result: unknown) { return (result as { data?: Record<string, unknown> })?.data ?? {}; }
function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('234')) return '+' + digits;
  if (digits.startsWith('0')) return '+234' + digits.slice(1);
  return '+' + digits;
}
function normalizeAccountNumber(value: unknown) {
  return String(value ?? '').replace(/\D/g, '');
}
function accountRows(value: unknown): KatpayAccount[] {
  if (Array.isArray(value)) return value as KatpayAccount[];
  if (value && typeof value === 'object' && Array.isArray((value as { accounts?: unknown }).accounts)) {
    return (value as { accounts: unknown[] }).accounts as KatpayAccount[];
  }
  return [];
}

@Injectable()
export class WalletService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WalletService.name);
  private timer?: NodeJS.Timeout;
  private reconciling = false;

  constructor(private readonly db: PrismaService, private readonly katpay: KatpayService, private readonly commerce: CommerceService) {}

  onModuleInit() {
    if (process.env.WALLET_RECONCILE === 'off') return;
    // Safety net: do not depend on webhooks alone. Set WALLET_RECONCILE=off to disable.
    this.timer = setInterval(() => { void this.reconcilePendingFunding(); }, 60_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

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
    const ledgerBalanceKobo = await walletLedgerBalance(this.db, wallet.id);
    return { balanceKobo: wallet.balanceKobo, balanceNaira: wallet.balanceKobo / 100,
      accounts: (wallet.katpayAccounts as unknown as KatpayAccount[] | null) || [], transactions,
      ledgerBalanceKobo, ledgerBalanced: ledgerBalanceKobo === wallet.balanceKobo,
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
      const entry = await tx.walletTransaction.create({ data: { walletId: wallet.id, kind: 'SERVICE_PURCHASE', amountKobo, reference,
        description: 'K-Tech service order ' + orderId, status: 'PROCESSING', details: { orderId } } });
      await postWalletMovement(tx, wallet.id, 'SERVICE_PURCHASE', amountKobo, reference, entry.description, entry.id);
      return entry;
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
      if (refunded.count) {
        await tx.wallet.update({ where: { id: entry.walletId }, data: { balanceKobo: { increment: entry.amountKobo } } });
        await reverseWalletMovement(tx, entry.reference, entry.description + ' (ledger reversal)');
      }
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
    const providerKey = 'KATPAY:' + reference;
    try {
      await this.commerce.begin({ provider: 'KATPAY', productCode: 'WALLET_FUNDING', idempotencyKey: providerKey,
        request: { amountNaira: dto.amountNaira, reference } });
      await this.commerce.updateTransaction(providerKey, { status: 'SUBMITTED' });
      const callbackUrl = process.env.KATPAY_CALLBACK_URL;
      if (!callbackUrl) throw new ServiceUnavailableException('KATPAY_CALLBACK_URL is not configured on the API.');
      const response = await this.katpay.createTransferPayment({ amount: dto.amountNaira, name: user.name, email: user.email,
        phone: user.phone ? normalizePhone(user.phone) : undefined, reference, callbackUrl });
      const data = dataOf(response);
      await this.commerce.updateTransaction(providerKey, { status: 'PENDING', providerStatus: String(data.status || 'pending'), externalReference: typeof data.uuid === 'string' ? data.uuid : null, response });
      return this.db.walletTransaction.update({ where: { id: entry.id }, data: {
        providerReference: typeof data.uuid === 'string' ? data.uuid : null, status: 'PENDING', details: response as Prisma.InputJsonValue,
      } });
    } catch (error) {
      await this.commerce.updateTransaction(providerKey, { status: 'REVIEW', errorMessage: (error as Error).message }).catch(() => {});
      await this.db.walletTransaction.update({ where: { id: entry.id }, data: { status: 'REVIEW', details: { note: 'KatPay funding initiation needs status reconciliation.' } } });
      throw error;
    }
  }

  async verifyFunding(userId: string, reference: string) {
    const wallet = await this.userWallet(userId);
    const entry = await this.db.walletTransaction.findFirst({ where: { walletId: wallet.id, reference, kind: 'FUNDING' } });
    if (!entry) throw new NotFoundException('Wallet funding request not found.');
    return this.settleFunding(entry);
  }

  /**
   * The single place where a funding is settled. It asks KatPay (authenticated) for the real status, so whoever
   * triggers it (the user's button, a webhook, the background job) never has to be trusted. Safe to call any
   * number of times: the status guard in updateMany means the wallet is credited at most once.
   */
  async settleFunding(entry: Pick<WalletTransaction, 'id' | 'walletId' | 'reference' | 'status' | 'description'>) {
    if (!['PENDING', 'PROCESSING', 'REVIEW'].includes(entry.status)) {
      return this.db.walletTransaction.findUniqueOrThrow({ where: { id: entry.id } });
    }
    const response = await this.katpay.verifyTransfer(entry.reference);
    const data = dataOf(response);
    const providerStatus = String(data.status || '').toLowerCase();
    if (providerStatus === 'completed') {
      const receivedNaira = Number(data.amount_received ?? data.amount ?? 0);
      if (!Number.isFinite(receivedNaira) || receivedNaira < 100) throw new ConflictException('KatPay returned an invalid paid amount.');
      const settled = await this.db.$transaction(async tx => {
        const changed = await tx.walletTransaction.updateMany({ where: { id: entry.id, status: { in: ['PENDING', 'PROCESSING', 'REVIEW'] } },
          data: { status: 'COMPLETED', amountKobo: Math.round(receivedNaira * 100), details: response as Prisma.InputJsonValue } });
        if (changed.count) {
          const amountKobo = Math.round(receivedNaira * 100);
          await tx.wallet.update({ where: { id: entry.walletId }, data: { balanceKobo: { increment: amountKobo } } });
          await postWalletMovement(tx, entry.walletId, 'FUNDING', amountKobo, entry.reference, entry.description, entry.id);
        }
        return tx.walletTransaction.findUniqueOrThrow({ where: { id: entry.id } });
      });
      await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'COMPLETED', providerStatus, response });
      return settled;
    }
    if (['expired', 'cancelled', 'canceled', 'failed'].includes(providerStatus)) {
      await this.db.walletTransaction.updateMany({ where: { id: entry.id, status: { in: ['PENDING', 'PROCESSING'] } },
        data: { status: 'FAILED', details: response as Prisma.InputJsonValue } });
      await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'FAILED', providerStatus, response });
    } else if (providerStatus) {
      await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'PENDING', providerStatus, response });
    }
    return this.db.walletTransaction.findUniqueOrThrow({ where: { id: entry.id } });
  }

  /**
   * KatPay webhook. Dynamic transfer events use KatPay's authenticated verify endpoint before crediting.
   * Permanent-account events use the documented net amount after account/merchant/status checks,
   * with provider-reference idempotency and an atomic balance update.
   */
  async handleKatpayCallback(body: unknown) {
    const inbox = await this.commerce.receiveWebhook('KATPAY', body);
    try {
      const result = await this.processKatpayCallback(body);
      await this.commerce.finishWebhook(inbox.id, 'PROCESSED');
      return result;
    } catch (error) {
      await this.commerce.finishWebhook(inbox.id, 'FAILED', (error as Error).message).catch(() => {});
      throw error;
    }
  }

  private async processKatpayCallback(body: unknown) {
    let raw = '';
    try { raw = JSON.stringify(body ?? {}); } catch { raw = '[unserialisable body]'; }
    this.logger.log('KATPAY_WEBHOOK ' + raw.slice(0, 4000));

    const virtualPayment = extractVirtualAccountPayment(body);
    if (virtualPayment) {
      const result = await this.creditVirtualAccountPayment(virtualPayment);
      if (result.kind === 'credited') return { received: true, settled: 1, staticAccount: true };
      if (result.kind === 'duplicate') return { received: true, settled: 0, duplicate: true, staticAccount: true };
      return { received: true, settled: 0, ignored: result.reason, staticAccount: true };
    }

    const { references, uuids } = extractCandidates(body);
    const entries = await this.db.walletTransaction.findMany({
      where: { kind: 'FUNDING', status: { in: ['PENDING', 'PROCESSING', 'REVIEW'] },
        OR: [{ reference: { in: references } }, { providerReference: { in: uuids } }] },
      take: 10,
    });
    if (!entries.length) {
      this.logger.warn('KATPAY_WEBHOOK matched no pending funding request.');
      return { received: true, settled: 0 };
    }
    let settled = 0;
    let failed = 0;
    for (const entry of entries) {
      try {
        const result = await this.settleFunding(entry);
        if (result.status === 'COMPLETED') settled++;
      } catch (error) {
        failed++;
        this.logger.error('KATPAY_WEBHOOK could not settle ' + entry.reference + ': ' + (error as Error).message);
      }
    }
    // A non-2xx answer makes KatPay retry later, which is what we want if we could not confirm the payment.
    if (failed) throw new ServiceUnavailableException('Could not confirm the payment with KatPay yet.');
    return { received: true, settled };
  }

  /**
   * Credits a KatPay permanent-account payment. The account number is the routing key, while the
   * provider reference is the idempotency key. The whole insert + balance update is one transaction,
   * so a retry cannot credit the same deposit twice.
   */
  private async creditVirtualAccountPayment(payment: ReturnType<typeof extractVirtualAccountPayment>) {
    if (!payment) return { kind: 'ignored' as const, reason: 'unsupported_event' };
    if (process.env.KATPAY_STATIC_WEBHOOK_CREDIT === 'off') return { kind: 'ignored' as const, reason: 'disabled' };
    const configuredMerchant = process.env.KATPAY_MERCHANT_ID?.trim();
    if (configuredMerchant && payment.merchantId !== configuredMerchant) {
      this.logger.warn('KATPAY_WEBHOOK ignored a payment for another merchant.');
      return { kind: 'ignored' as const, reason: 'merchant_mismatch' };
    }
    if (payment.currency !== 'NGN') return { kind: 'ignored' as const, reason: 'unsupported_currency' };
    if (!(String(payment.status) === '1' || String(payment.status).toLowerCase() === 'success' || String(payment.status).toLowerCase() === 'completed')) {
      return { kind: 'ignored' as const, reason: 'payment_not_successful' };
    }
    const amountKobo = Math.round(Number(payment.amountNaira) * 100);
    if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
      this.logger.error('KATPAY_WEBHOOK payment had an invalid net amount.');
      return { kind: 'ignored' as const, reason: 'invalid_amount' };
    }

    const wallets = await this.db.wallet.findMany({ select: { id: true, katpayAccounts: true } });
    const accountNumber = normalizeAccountNumber(payment.accountNumber);
    const wallet = wallets.find(candidate => accountRows(candidate.katpayAccounts).some(account => {
      const row = account as KatpayAccount & { accountNumber?: string };
      return normalizeAccountNumber(row.account_number || row.accountNumber) === accountNumber;
    }));
    if (!wallet) {
      this.logger.warn('KATPAY_WEBHOOK matched no wallet for account ' + accountNumber + '.');
      return { kind: 'ignored' as const, reason: 'account_not_found' };
    }

    const reference = 'KCB-VA-' + payment.providerReference.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 180);
    const details = {
      source: 'katpay_virtual_account_webhook', eventType: payment.eventType,
      accountNumber, merchantId: payment.merchantId || null, providerReference: payment.providerReference,
      currency: payment.currency, grossAmountNaira: payment.grossAmountNaira,
      feeAmountNaira: payment.feeAmountNaira, netAmountNaira: payment.netAmountNaira ?? payment.amountNaira,
    } as Prisma.InputJsonValue;
    const providerKey = 'KATPAY:' + payment.providerReference;
    await this.commerce.begin({ provider: 'KATPAY', productCode: 'WALLET_FUNDING', idempotencyKey: providerKey,
      request: details });
    await this.commerce.updateTransaction(providerKey, { status: 'SUBMITTED', providerStatus: String(payment.status) });
    try {
      const inserted = await this.db.$transaction(async tx => {
        const existing = await tx.walletTransaction.findUnique({ where: { providerReference: payment.providerReference } });
        if (existing) return false;
        const entry = await tx.walletTransaction.create({ data: {
          walletId: wallet.id, kind: 'FUNDING', status: 'COMPLETED', amountKobo,
          reference, providerReference: payment.providerReference,
          description: 'KatPay permanent account funding', details,
        } });
        await tx.wallet.update({ where: { id: wallet.id }, data: { balanceKobo: { increment: amountKobo } } });
        await postWalletMovement(tx, wallet.id, 'FUNDING', amountKobo, reference, entry.description, entry.id);
        return true;
      });
      await this.commerce.updateTransaction(providerKey, { status: 'COMPLETED', providerStatus: String(payment.status), externalReference: payment.providerReference, response: details });
      if (!inserted) return { kind: 'duplicate' as const };
    } catch (error) {
      // Two KatPay retries can arrive at the same time. The unique provider reference makes the
      // second transaction fail safely; after checking the row we can acknowledge it as a duplicate.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const existing = await this.db.walletTransaction.findUnique({ where: { providerReference: payment.providerReference } });
        if (existing) {
          await this.commerce.updateTransaction(providerKey, { status: 'COMPLETED', providerStatus: String(payment.status), externalReference: payment.providerReference, response: details });
          return { kind: 'duplicate' as const };
        }
      }
      await this.commerce.updateTransaction(providerKey, { status: 'REVIEW', errorMessage: (error as Error).message }).catch(() => {});
      throw error;
    }
    this.logger.log('KATPAY_WEBHOOK credited ' + amountKobo + ' kobo to wallet ' + wallet.id + '.');
    return { kind: 'credited' as const };
  }

  /** Background safety net: settles or fails pending checkouts even if the webhook never arrives. */
  async reconcilePendingFunding() {
    if (this.reconciling || !this.katpay.configured) return;
    this.reconciling = true;
    try {
      const entries = await this.db.walletTransaction.findMany({
        where: { kind: 'FUNDING', status: { in: ['PENDING', 'PROCESSING', 'REVIEW'] }, createdAt: { gte: new Date(Date.now() - 24 * 3600 * 1000) } },
        orderBy: { createdAt: 'asc' }, take: 50,
      });
      for (const entry of entries) {
        try { await this.settleFunding(entry); }
        catch (error) { this.logger.warn('Reconcile ' + entry.reference + ': ' + (error as Error).message); }
      }
    } catch (error) {
      this.logger.error('Funding reconcile failed: ' + (error as Error).message);
    } finally {
      this.reconciling = false;
    }
  }

  async payout(userId: string, dto: WalletPayoutDto) {
    const wallet = await this.userWallet(userId);
    if (dto.amountKobo % 100 !== 0) throw new BadRequestException('Transfer amount must be a whole number of naira.');
    const reference = 'KCB-PAY-' + randomUUID();
    const entry = await this.db.$transaction(async tx => {
      const debited = await tx.wallet.updateMany({ where: { id: wallet.id, balanceKobo: { gte: dto.amountKobo } }, data: { balanceKobo: { decrement: dto.amountKobo } } });
      if (!debited.count) throw new ConflictException('Your wallet balance is too low for this transfer.');
      const entry = await tx.walletTransaction.create({ data: { walletId: wallet.id, kind: 'PAYOUT', amountKobo: dto.amountKobo, reference,
        description: 'Bank transfer to ' + dto.accountNumber, status: 'PROCESSING', providerReference: reference,
        details: { bankCode: dto.bankCode, accountNumber: dto.accountNumber, accountName: dto.accountName } } });
      await postWalletMovement(tx, wallet.id, 'PAYOUT', dto.amountKobo, reference, entry.description, entry.id);
      return entry;
    });
    const providerKey = 'KATPAY:' + reference;
    try {
      await this.commerce.begin({ provider: 'KATPAY', productCode: 'PAYOUT', idempotencyKey: providerKey,
        request: { amountKobo: dto.amountKobo, bankCode: dto.bankCode, accountNumber: dto.accountNumber, reference } });
      await this.commerce.updateTransaction(providerKey, { status: 'SUBMITTED' });
      const response = await this.katpay.createPayout({ amount: dto.amountKobo / 100, bankCode: dto.bankCode,
        accountNumber: dto.accountNumber, accountName: dto.accountName, reference });
      const data = dataOf(response);
      const state = String(data.status || (response as { status?: string }).status || 'processing').toLowerCase();
      if (state === 'failed') {
        await this.commerce.updateTransaction(providerKey, { status: 'FAILED', providerStatus: state, response });
        return this.refundFailedPayout(entry.id, response);
      }
      await this.commerce.updateTransaction(providerKey, { status: state === 'completed' ? 'COMPLETED' : 'PENDING', providerStatus: state, externalReference: typeof data.reference === 'string' ? data.reference : reference, response });
      return this.db.walletTransaction.update({ where: { id: entry.id }, data: {
        status: state === 'completed' ? 'COMPLETED' : 'PENDING', providerReference: typeof data.reference === 'string' ? data.reference : reference,
        details: response as Prisma.InputJsonValue,
      } });
    } catch (error) {
      await this.commerce.updateTransaction(providerKey, { status: 'REVIEW', errorMessage: (error as Error).message }).catch(() => {});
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
    if (status === 'failed') {
      await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'FAILED', providerStatus: status, response });
      return this.refundFailedPayout(entry.id, response);
    }
    if (status === 'completed') {
      await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'COMPLETED', providerStatus: status, response });
      return this.db.walletTransaction.update({ where: { id: entry.id }, data: { status: 'COMPLETED', details: response as Prisma.InputJsonValue } });
    }
    await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'PENDING', providerStatus: status || 'pending', response });
    return entry;
  }

  private async refundFailedPayout(id: string, response: unknown) {
    return this.db.$transaction(async tx => {
      const entry = await tx.walletTransaction.findUniqueOrThrow({ where: { id } });
      const updated = await tx.walletTransaction.updateMany({ where: { id, status: { in: ['PROCESSING', 'PENDING', 'REVIEW'] } }, data: { status: 'FAILED', details: response as Prisma.InputJsonValue } });
      if (updated.count) {
        await tx.wallet.update({ where: { id: entry.walletId }, data: { balanceKobo: { increment: entry.amountKobo } } });
        await reverseWalletMovement(tx, entry.reference, entry.description + ' (ledger reversal)');
      }
      await this.commerce.updateTransaction('KATPAY:' + entry.reference, { status: 'FAILED', response });
      return tx.walletTransaction.findUniqueOrThrow({ where: { id } });
    });
  }
}
