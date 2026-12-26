import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, QuestionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { parseUpload } from './import.parser';
import { fingerprint, missingHeaders, ParsedQuestion, validateRow } from './import.validator';
import { NotificationsService } from '../notifications/notifications.service';

export interface UploadedFileLike {
  originalname: string;
  buffer: Buffer;
}
export interface ImportOptions {
  commit: boolean;
  publish: boolean;
  strict: boolean;
}
interface RowError {
  row: number;
  messages: string[];
}
interface GoodRow {
  row: number;
  q: ParsedQuestion;
  subjectId: string;
  fp: string;
}

const MAX_ROWS = 5000;
const CHUNK = 100;
const ERROR_LIMIT = 200;

function normalizeSubjectName(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

const SUBJECT_ALIASES: Record<string, string> = {
  'english': 'ENG', 'english language': 'ENG', 'use of english': 'ENG', 'use of english language': 'ENG',
  'math': 'MTH', 'mathematics': 'MTH', 'general mathematics': 'MTH',
  'agriculture': 'AGR', 'agricultural science': 'AGR',
  'financial accounting': 'ACC', 'principle of account': 'ACC', 'principle of accounts': 'ACC',
  'principles of account': 'ACC', 'principles of accounts': 'ACC', 'accounting': 'ACC',
  'christian religious knowledge': 'CRS', 'christian religious studies': 'CRS', 'crk': 'CRS',
  'islamic religious knowledge': 'IRS', 'islamic religious studies': 'IRS',
  'home economics': 'HOM', 'home management': 'HOM',
  'physical education': 'PHE', 'physical health education': 'PHE', 'physical and health education': 'PHE',
  'fine art': 'VAS', 'art fine art': 'VAS', 'visual art': 'VAS', 'visual arts': 'VAS', 'art': 'VAS',
  'literature in english': 'LIT', 'literature in english language': 'LIT',
  'nigerian history': 'HIS', 'hausa language': 'HAU', 'igbo language': 'IGB', 'yoruba language': 'YOR',
  'civic education': 'CIV', 'civic': 'CIV',
  'commerce': 'COM', 'music': 'MUS', 'computer studies': 'CMP', 'computer science': 'CMP',
};

function findSubject(subjects: Array<{ id: string; code: string; name: string }>, subjectName: string) {
  const normalized = normalizeSubjectName(subjectName);
  const aliasCode = SUBJECT_ALIASES[normalized];
  return subjects.find(subject => normalizeSubjectName(subject.code) === normalized || normalizeSubjectName(subject.name) === normalized)
    || (aliasCode ? subjects.find(subject => subject.code.toUpperCase() === aliasCode) : undefined);
}

@Injectable()
export class ImportService {
  constructor(private prisma: PrismaService, private notifications: NotificationsService) {}

  async importQuestions(file: UploadedFileLike, userId: string, opts: ImportOptions) {
    const { headers, rows } = await parseUpload(file.originalname, file.buffer);

    const missing = missingHeaders(headers);
    if (missing.length) throw new BadRequestException({ message: 'Missing required columns', missing });
    if (!rows.length) throw new BadRequestException('The file has no data rows');
    if (rows.length > MAX_ROWS) throw new BadRequestException(`Maximum ${MAX_ROWS} rows per file`);

    const bodies = await this.prisma.examBody.findMany({ include: { subjects: true } });
    const errors: RowError[] = [];
    const good: GoodRow[] = [];
    const seen = new Map<string, number>();

    for (const { rowNumber, data } of rows) {
      const parsed = validateRow(data);
      if (!parsed.ok) {
        errors.push({ row: rowNumber, messages: parsed.errors });
        continue;
      }
      const q = parsed.value;
      const body = bodies.find((b) => b.code === q.examBody);
      if (!body) {
        errors.push({ row: rowNumber, messages: [`Unknown exam_body "${q.examBody}"`] });
        continue;
      }
      // Match the subject code, canonical name, or a known spelling used by exam files.
      const subject = findSubject(body.subjects, q.subject);
      if (!subject) {
        const otherBodies = bodies.filter(other => other.code !== q.examBody && findSubject(other.subjects, q.subject)).map(other => other.code);
        errors.push({ row: rowNumber, messages: [otherBodies.length
          ? `Subject "${q.subject}" is not configured for ${q.examBody}; it exists for ${otherBodies.join(', ')}. Check the exam_body value in this row.`
          : `Unknown subject "${q.subject}" for ${q.examBody}. Use the subject code/name listed for this exam board.`] });
        continue;
      }
      const fp = fingerprint(q.examBody, subject.code, q.year, q.stem);
      if (seen.has(fp)) {
        errors.push({ row: rowNumber, messages: [`duplicate of row ${seen.get(fp)} in this file`] });
        continue;
      }
      seen.set(fp, rowNumber);
      good.push({ row: rowNumber, q, subjectId: subject.id, fp });
    }

    const summary = { total: rows.length, valid: good.length, failed: errors.length };
    const report = { errors: errors.slice(0, ERROR_LIMIT), errorsTruncated: errors.length > ERROR_LIMIT };

    if (!opts.commit) return { committed: false, reason: 'dry run (add ?commit=true to save)', ...summary, created: 0, updated: 0, ...report };
    if (opts.strict && errors.length) return { committed: false, reason: 'strict mode: fix the invalid rows first', ...summary, created: 0, updated: 0, ...report };

    // Commit with few, large queries: when the database is far away (e.g. a Supabase region on another
    // continent) every round trip is slow, so per-row queries inside one transaction time out.
    const topicIds = await this.ensureTopics(good);
    const found = await this.prisma.question.findMany({
      where: { fingerprint: { in: good.map((g) => g.fp) } },
      select: { id: true, fingerprint: true },
    });
    const existingByFp = new Map(found.map((e) => [e.fingerprint, e.id]));

    let created = 0;
    let updated = 0;
    for (let i = 0; i < good.length; i += CHUNK) {
      const newRows = [];
      const newOptions = [];
      const toUpdate: { id: string; fields: any; options: ParsedQuestion['options'] }[] = [];

      for (const g of good.slice(i, i + CHUNK)) {
        const { q, subjectId, fp } = g;
        const topicId = q.topic ? topicIds.get(`${subjectId}|${q.topic}`) ?? null : null;
        const fields = {
          subjectId, topicId, year: q.year ?? null, stem: q.stem, imageUrl: q.imageUrl ?? null,
          explanation: q.explanation ?? null, difficulty: q.difficulty,
          externalId: q.externalId ?? null, source: q.source ?? null,
        };
        const existingId = existingByFp.get(fp);
        if (existingId) {
          toUpdate.push({ id: existingId, fields, options: q.options });
        } else {
          const id = randomUUID();
          newRows.push({ id, ...fields, fingerprint: fp, status: opts.publish ? QuestionStatus.PUBLISHED : QuestionStatus.DRAFT });
          for (const o of q.options) newOptions.push({ questionId: id, label: o.label, text: o.text, isCorrect: o.isCorrect });
        }
      }

      await this.prisma.$transaction(
        async (tx) => {
          if (newRows.length) {
            await tx.question.createMany({ data: newRows });
            await tx.option.createMany({ data: newOptions });
          }
          if (toUpdate.length) {
            await tx.option.deleteMany({ where: { questionId: { in: toUpdate.map((u) => u.id) } } });
            for (const u of toUpdate) {
              await tx.question.update({
                where: { id: u.id },
                data: { ...u.fields, ...(opts.publish ? { status: QuestionStatus.PUBLISHED } : {}) },
              });
            }
            await tx.option.createMany({
              data: toUpdate.flatMap((u) => u.options.map((o) => ({ questionId: u.id, label: o.label, text: o.text, isCorrect: o.isCorrect }))),
            });
          }
        },
        { timeout: 120_000, maxWait: 20_000 },
      );
      created += newRows.length;
      updated += toUpdate.length;
    }

    const batch = await this.prisma.importBatch.create({
      data: {
        userId, filename: file.originalname, total: rows.length, created, updated, failed: errors.length,
        errors: errors.slice(0, ERROR_LIMIT) as unknown as Prisma.InputJsonValue,
      },
    });
    if (opts.publish && created + updated > 0) {
      await this.notifications.publish({
        title: 'New CBT questions available',
        message: `${created + updated} exam questions are now available for practice. Open CBT Practice and choose a subject and year.`,
        kind: 'QUESTIONS', href: '#/practice',
      }, userId).catch(() => undefined);
    }
    return { committed: true, importId: batch.id, ...summary, created, updated, ...report };
  }

  /** Creates any missing topics in two queries and returns "subjectId|name" -> topic id. */
  private async ensureTopics(good: GoodRow[]) {
    const wanted = new Map<string, { subjectId: string; name: string }>();
    for (const g of good) {
      if (g.q.topic) wanted.set(`${g.subjectId}|${g.q.topic}`, { subjectId: g.subjectId, name: g.q.topic });
    }
    const ids = new Map<string, string>();
    if (!wanted.size) return ids;
    const list = [...wanted.values()];
    await this.prisma.topic.createMany({ data: list, skipDuplicates: true });
    const rows = await this.prisma.topic.findMany({ where: { OR: list.map((t) => ({ subjectId: t.subjectId, name: t.name })) } });
    for (const r of rows) ids.set(`${r.subjectId}|${r.name}`, r.id);
    return ids;
  }
}
