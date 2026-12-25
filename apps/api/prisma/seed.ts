import { NestFactory } from '@nestjs/core';
import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AppModule } from '../src/app.module';
import { DEFAULT_ADMIN_PASSWORD, isLocalDatabase } from '../src/common/admin-account';
import { ImportService } from '../src/import/import.service';
import { seedStudySamples } from './study-samples';

const prisma = new PrismaClient();

const SUBJECTS: [string, string][] = [
  ['ENG', 'English Language'], ['MTH', 'Mathematics'], ['PHY', 'Physics'], ['CHM', 'Chemistry'],
  ['BIO', 'Biology'], ['ECO', 'Economics'], ['GOV', 'Government'], ['LIT', 'Literature in English'],
  ['GEO', 'Geography'], ['AGR', 'Agricultural Science'], ['COM', 'Commerce'], ['ACC', 'Financial Accounting'],
  ['ARA', 'Arabic'], ['CRS', 'Christian Religious Studies'], ['FRE', 'French'], ['HAU', 'Hausa'],
  ['HIS', 'Nigerian History'], ['HOM', 'Home Management'], ['IGB', 'Igbo'], ['IRS', 'Islamic Studies'],
  ['MUS', 'Music'], ['PHE', 'Physical Education'], ['CMP', 'Computer Studies'], ['VAS', 'Visual Arts'], ['YOR', 'Yoruba'],
];
const JAMB_SUBJECT_NAMES: Record<string, string> = {
  ENG: 'Use of English', AGR: 'Agriculture', ACC: 'Principles of Accounts', HIS: 'History',
  HOM: 'Home Economics', PHE: 'Physical and Health Education', VAS: 'Art (Fine Art)',
};
const PERMISSIONS: Array<[string, string]> = [
  ['admin.access', 'Access staff administration tools'], ['users.manage', 'View and manage user and staff accounts'],
  ['questions.import', 'Import question files'], ['questions.publish', 'Publish or archive questions'],
  ['content.manage', 'Manage books, news and learning content'], ['services.read', 'View service orders and requests'],
  ['services.manage', 'Manage paid student services'], ['pricing.manage', 'Change platform pricing'],
  ['finance.read', 'View wallet and financial reports'], ['finance.manage', 'Approve or reconcile financial operations'],
  ['teachers.manage', 'Review teachers and resolve lessons'], ['reports.read', 'View operational reports'],
];

async function main() {
  // Checked before anything is written.
  const email = (process.env.SEED_ADMIN_EMAIL ?? 'admin@kindness.local').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? DEFAULT_ADMIN_PASSWORD;
  if (password === DEFAULT_ADMIN_PASSWORD && !isLocalDatabase(process.env.DATABASE_URL)) {
    throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in apps/api/.env first. The default password is only allowed on a local database.');
  }
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing && existing.role !== Role.ADMIN) {
    throw new Error(`${email} is already registered as ${existing.role}. Run "npm run admin:create" to make it an administrator with a new password.`);
  }

  for (const [code, description] of PERMISSIONS) {
    await prisma.permission.upsert({ where: { code }, update: { description }, create: { code, description } });
  }
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  for (const permission of allPermissions) {
    await prisma.rolePermission.upsert({ where: { role_permissionCode: { role: Role.ADMIN, permissionCode: permission.code } }, update: {}, create: { role: Role.ADMIN, permissionCode: permission.code } });
  }
  for (const code of ['admin.access', 'questions.import', 'questions.publish', 'content.manage', 'services.read']) {
    await prisma.rolePermission.upsert({ where: { role_permissionCode: { role: Role.EDITOR, permissionCode: code } }, update: {}, create: { role: Role.EDITOR, permissionCode: code } });
  }

  for (const [code, name] of [['JAMB', 'Joint Admissions and Matriculation Board'], ['WAEC', 'West African Examinations Council'], ['NECO', 'National Examinations Council']]) {
    const body = await prisma.examBody.upsert({ where: { code }, update: { name }, create: { code, name } });
    for (const [sc, canonicalName] of SUBJECTS) {
      const sn = code === 'JAMB' ? JAMB_SUBJECT_NAMES[sc] || canonicalName : canonicalName;
      await prisma.subject.upsert({
        where: { examBodyId_code: { examBodyId: body.id, code: sc } },
        update: { name: sn },
        create: { examBodyId: body.id, code: sc, name: sn },
      });
    }
  }

  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { name: 'Kindness Admin', email, passwordHash: await bcrypt.hash(password, 12), role: Role.ADMIN },
  });

  // Load the sample bank through the real import pipeline (same code path editors use).
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const result = await app.get(ImportService).importQuestions(
    { originalname: 'jamb-sample-questions.csv', buffer: readFileSync(join(__dirname, '../sample/jamb-sample-questions.csv')) },
    admin.id,
    { commit: true, publish: true, strict: true },
  );
  await app.close();

  console.log(`Seeded exam bodies and subjects. Admin: ${email}`);
  console.log(`Sample questions: ${result.created} created, ${result.updated} updated, ${result.failed} failed`);
  if (existing) console.log('This admin already existed, so the password was NOT changed. Use "npm run admin:create" to reset it.');
  if (password === DEFAULT_ADMIN_PASSWORD) console.warn('WARNING: default admin password in use. Change it before deploying.');
}

const task = process.argv.includes('--study-samples-only')
  ? seedStudySamples(prisma).then(count => console.log('Added ' + count + ' original starter practice questions.'))
  : main();
task.catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
