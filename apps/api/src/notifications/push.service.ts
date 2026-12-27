import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from '@nestjs/common';
import { Prisma, PushDeliveryStatus } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import * as webPush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import { PushSubscriptionDto } from './push.dto';

const MAX_ATTEMPTS = 6;
const LEASE_MS = 60_000;
const BROWSER_HOSTS = ['fcm.googleapis.com', 'android.googleapis.com', 'push.services.mozilla.com', 'push.apple.com', 'notify.windows.com', 'notify.live.net', 'wns.windows.com'];

@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushService.name);
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly db: PrismaService) {}

  private get config() {
    const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
    const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
    const subject = process.env.WEB_PUSH_SUBJECT;
    return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
  }

  publicConfig() { return { enabled: !!this.config, publicKey: this.config?.publicKey ?? null }; }

  private checkEndpoint(endpoint: string) {
    const host = new URL(endpoint).hostname.toLowerCase();
    const extra = (process.env.WEB_PUSH_EXTRA_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
    if (![...BROWSER_HOSTS, ...extra].some(domain => host === domain || host.endsWith('.' + domain))) {
      throw new BadRequestException('This browser push service is not supported.');
    }
  }

  async subscribe(userId: string, dto: PushSubscriptionDto) {
    if (!this.config) throw new ServiceUnavailableException('Push notifications are not configured yet.');
    this.checkEndpoint(dto.endpoint);
    await this.db.$transaction(async tx => {
      const existing = await tx.pushSubscription.findUnique({ where: { endpoint: dto.endpoint } });
      if (existing && existing.userId !== userId) await tx.pushSubscription.delete({ where: { id: existing.id } });
      await tx.pushSubscription.upsert({ where: { endpoint: dto.endpoint },
        create: { userId, endpoint: dto.endpoint, p256dh: dto.keys.p256dh, authKey: dto.keys.auth },
        update: { userId, p256dh: dto.keys.p256dh, authKey: dto.keys.auth, disabledAt: null } });
    });
    return { subscribed: true };
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.db.pushSubscription.updateMany({ where: { userId, endpoint, disabledAt: null }, data: { disabledAt: new Date() } });
    return { subscribed: false };
  }

  async test(userId: string, endpoint: string) {
    const config = this.config;
    if (!config) throw new ServiceUnavailableException('Push notifications are not configured yet.');
    const device = await this.db.pushSubscription.findFirst({ where: { userId, endpoint, disabledAt: null } });
    if (!device) throw new NotFoundException('This device is not subscribed.');
    await this.send(device, { id: 'test-' + randomUUID(), title: 'Kindness One', body: 'Push notifications are enabled on this device.', href: '#/overview' }, config);
    return { accepted: true };
  }

  private send(device: { endpoint: string; p256dh: string; authKey: string }, payload: object, config: { subject: string; publicKey: string; privateKey: string }) {
    return webPush.sendNotification({ endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.authKey } }, JSON.stringify(payload),
      { vapidDetails: config, TTL: 86400, urgency: 'high', timeout: 15000 });
  }

  onModuleInit() {
    this.timer = setInterval(() => { void this.drain(); }, 10000);
    this.timer.unref();
    void this.drain();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  private async drain() {
    const config = this.config;
    if (!config || this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const due: Prisma.PushDeliveryWhereInput = { OR: [
        { status: PushDeliveryStatus.PENDING, nextAttemptAt: { lte: now } },
        { status: PushDeliveryStatus.PROCESSING, leaseUntil: { lte: now } },
      ] };
      const jobs = await this.db.pushDelivery.findMany({ where: due, orderBy: { nextAttemptAt: 'asc' }, take: 80,
        include: { notification: true, subscription: true } });
      for (let offset = 0; offset < jobs.length; offset += 8) {
        await Promise.all(jobs.slice(offset, offset + 8).map(async job => {
          const claim = await this.db.pushDelivery.updateMany({ where: { id: job.id, ...due }, data: {
            status: PushDeliveryStatus.PROCESSING, leaseUntil: new Date(Date.now() + LEASE_MS), attempts: { increment: 1 },
          } });
          if (!claim.count) return;
          const attempts = job.attempts + 1;
          if (job.subscription.disabledAt || (job.notification.expiresAt && job.notification.expiresAt <= now)) {
            await this.db.pushDelivery.update({ where: { id: job.id }, data: { status: PushDeliveryStatus.FAILED, leaseUntil: null, lastError: 'Expired or unsubscribed' } });
            return;
          }
          try {
            await this.send(job.subscription, { id: job.notification.id, title: job.notification.title, body: job.notification.message, href: job.notification.href, kind: job.notification.kind }, config);
            await this.db.pushDelivery.update({ where: { id: job.id }, data: { status: PushDeliveryStatus.DELIVERED, deliveredAt: new Date(), leaseUntil: null, lastError: null } });
          } catch (error) {
            const status = (error as { statusCode?: number }).statusCode;
            const gone = status === 404 || status === 410;
            const permanent = gone || (!!status && status >= 400 && status < 500 && status !== 429);
            if (gone) await this.db.pushSubscription.updateMany({ where: { id: job.subscriptionId }, data: { disabledAt: new Date() } });
            const failed = permanent || attempts >= MAX_ATTEMPTS;
            await this.db.pushDelivery.update({ where: { id: job.id }, data: {
              status: failed ? PushDeliveryStatus.FAILED : PushDeliveryStatus.PENDING, leaseUntil: null,
              nextAttemptAt: new Date(Date.now() + Math.min(3600000, 15000 * 2 ** (attempts - 1))),
              lastError: status ? `Push service HTTP ${status}` : 'Push service unavailable',
            } });
          }
        }));
      }
    } catch (error) { this.logger.warn('Push queue processing failed: ' + (error instanceof Error ? error.name : 'unknown')); }
    finally { this.running = false; }
  }

  async summary() {
    const [devices, statuses] = await Promise.all([
      this.db.pushSubscription.count({ where: { disabledAt: null } }),
      this.db.pushDelivery.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return { configured: !!this.config, devices, statuses: Object.fromEntries(statuses.map(row => [row.status, row._count._all])) };
  }

  async retryFailed() {
    const result = await this.db.pushDelivery.updateMany({ where: { status: PushDeliveryStatus.FAILED, subscription: { disabledAt: null },
      notification: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } },
      data: { status: PushDeliveryStatus.PENDING, attempts: 0, nextAttemptAt: new Date(), leaseUntil: null, lastError: null } });
    void this.drain();
    return { retried: result.count };
  }
}
