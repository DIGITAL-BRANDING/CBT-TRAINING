/**
 * Creates an administrator, or promotes the account with that email and replaces its password.
 * Reads SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD. Local: npm run admin:create
 */
import 'dotenv/config';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { adminProblem } from '../common/admin-account';

async function main(db: PrismaClient) {
  const email = (process.env.SEED_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? '';
  const problem = adminProblem(email, password);
  if (problem) throw new Error(problem);

  const existing = await db.user.findUnique({ where: { email }, select: { role: true } });
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.upsert({
    where: { email },
    update: { passwordHash, role: Role.ADMIN },
    create: { name: 'Kindness Admin', email, passwordHash, role: Role.ADMIN },
  });
  console.log(existing
    ? `Updated ${email}: was ${existing.role}, now ADMIN with the new password.`
    : `Created administrator ${email}.`);
}

const db = new PrismaClient();
main(db).catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => db.$disconnect());
