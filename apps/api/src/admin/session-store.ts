import { PrismaClient } from '@prisma/client';

/** Keeps panel sign-ins in the database, so restarts and redeploys do not sign staff out. */
export function createSessionStore(session: any, db: PrismaClient) {
  const expiry = (data: any) => new Date(data?.cookie?.expires || Date.now() + 8 * 3600 * 1000);
  class PrismaSessionStore extends session.Store {
    get(sid: string, done: (error: unknown, data?: unknown) => void) {
      db.adminSession.findUnique({ where: { sid } })
        .then(row => done(null, row && row.expiresAt > new Date() ? row.data : null), done);
    }
    set(sid: string, data: any, done?: (error?: unknown) => void) {
      const value = { data: JSON.parse(JSON.stringify(data)), expiresAt: expiry(data) };
      db.adminSession.upsert({ where: { sid }, create: { sid, ...value }, update: value })
        .then(() => db.adminSession.deleteMany({ where: { expiresAt: { lt: new Date() } } }))
        .then(() => done?.(), error => done?.(error));
    }
    destroy(sid: string, done?: (error?: unknown) => void) {
      db.adminSession.deleteMany({ where: { sid } }).then(() => done?.(), error => done?.(error));
    }
  }
  return new PrismaSessionStore();
}
