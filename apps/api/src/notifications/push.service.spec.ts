import { PushDeliveryStatus } from '@prisma/client';
import { PushService } from './push.service';
import { PrismaService } from '../prisma/prisma.service';

describe('push delivery queue', () => {
  const original = process.env;
  const job = { id: 'job', subscriptionId: 'device', attempts: 0,
    subscription: { id: 'device', endpoint: 'https://fcm.googleapis.com/test', p256dh: 'key', authKey: 'auth', disabledAt: null },
    notification: { id: 'notice', title: 'Update', message: 'New content', href: '#/news', kind: 'NEWS', expiresAt: null } };
  let db: any;
  let service: PushService;
  let send: jest.SpyInstance;

  beforeEach(() => {
    process.env = { ...original, WEB_PUSH_PUBLIC_KEY: 'public', WEB_PUSH_PRIVATE_KEY: 'private', WEB_PUSH_SUBJECT: 'mailto:admin@example.com' };
    db = { pushDelivery: { findMany: jest.fn().mockResolvedValue([job]), updateMany: jest.fn().mockResolvedValue({ count: 1 }), update: jest.fn().mockResolvedValue({}) },
      pushSubscription: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) } };
    service = new PushService(db as PrismaService);
    send = jest.spyOn(service as any, 'send').mockResolvedValue({});
  });
  afterEach(() => { process.env = original; jest.restoreAllMocks(); });

  it('marks accepted deliveries as delivered', async () => {
    await (service as any).drain();
    expect(send).toHaveBeenCalledTimes(1);
    expect(db.pushDelivery.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: PushDeliveryStatus.DELIVERED }) }));
  });
  it('retries temporary failures and disables expired subscriptions', async () => {
    send.mockRejectedValueOnce({ statusCode: 503 });
    await (service as any).drain();
    expect(db.pushDelivery.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: PushDeliveryStatus.PENDING }) }));
    send.mockRejectedValueOnce({ statusCode: 410 });
    await (service as any).drain();
    expect(db.pushSubscription.updateMany).toHaveBeenCalled();
    expect(db.pushDelivery.update).toHaveBeenLastCalledWith(expect.objectContaining({ data: expect.objectContaining({ status: PushDeliveryStatus.FAILED }) }));
  });
  it('does not send a delivery already claimed by another worker', async () => {
    db.pushDelivery.updateMany.mockResolvedValue({ count: 0 });
    await (service as any).drain();
    expect(send).not.toHaveBeenCalled();
  });
});
