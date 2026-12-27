import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PublishNotificationDto } from './notification.dto';
import { queuePush } from './push-queue';

@Injectable()
export class NotificationsService {
  constructor(private readonly db: PrismaService) {}

  async listForUser(userId: string) {
    const where = { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] };
    const [rows, unreadCount] = await Promise.all([
      this.db.platformNotification.findMany({
        where, orderBy: { createdAt: 'desc' }, take: 50,
        select: { id: true, title: true, message: true, kind: true, href: true, createdAt: true,
          reads: { where: { userId }, select: { readAt: true } } },
      }),
      this.db.platformNotification.count({ where: { ...where, reads: { none: { userId } } } }),
    ]);
    return { unreadCount, items: rows.map(({ reads, ...item }) => ({ ...item, read: reads.length > 0 })) };
  }

  async markRead(userId: string, notificationId: string) {
    const item = await this.db.platformNotification.findUnique({ where: { id: notificationId }, select: { id: true } });
    if (!item) throw new NotFoundException('Notification not found.');
    await this.db.notificationRead.upsert({
      where: { notificationId_userId: { notificationId, userId } },
      create: { notificationId, userId }, update: {},
    });
    return { read: true };
  }

  async markAllRead(userId: string) {
    const items = await this.db.platformNotification.findMany({
      where: { OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] }, select: { id: true }, take: 500,
    });
    if (items.length) await this.db.notificationRead.createMany({
      data: items.map(item => ({ notificationId: item.id, userId })), skipDuplicates: true,
    });
    return { read: items.length };
  }

  async publish(dto: PublishNotificationDto, createdById?: string) {
    return this.db.$transaction(async tx => {
      const item = await tx.platformNotification.create({ data: {
        title: dto.title.trim(), message: dto.message.trim(), kind: dto.kind,
        href: dto.href?.trim() || null, createdById: createdById || null,
      } });
      await queuePush(tx, item.id);
      return item;
    });
  }

  listRecent() {
    return this.db.platformNotification.findMany({
      orderBy: { createdAt: 'desc' }, take: 25,
      select: { id: true, title: true, message: true, kind: true, href: true, createdAt: true },
    });
  }

  async publishOnce(tx: Prisma.TransactionClient, dto: PublishNotificationDto, sourceKey: string, createdById?: string, expiresAt?: Date | null) {
    const existing = await tx.platformNotification.findUnique({ where: { sourceKey } });
    if (existing) return existing;
    const item = await tx.platformNotification.upsert({
      where: { sourceKey },
      create: { title: dto.title, message: dto.message, kind: dto.kind, href: dto.href || null, sourceKey, createdById: createdById || null, expiresAt: expiresAt || null },
      update: {},
    });
    await queuePush(tx, item.id);
    return item;
  }
}
