import { Prisma } from '@prisma/client';

/** Queue each active device once when an announcement is published. */
export async function queuePush(tx: Prisma.TransactionClient, notificationId: string) {
  await tx.$executeRaw`
    INSERT INTO "PushDelivery" ("id", "notificationId", "subscriptionId")
    SELECT gen_random_uuid()::text, ${notificationId}, "id" FROM "PushSubscription" WHERE "disabledAt" IS NULL
    ON CONFLICT ("notificationId", "subscriptionId") DO NOTHING
  `;
}
