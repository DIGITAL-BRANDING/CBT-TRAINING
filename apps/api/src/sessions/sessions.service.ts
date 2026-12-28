import {
  BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException,
} from '@nestjs/common';
import { QuestionStatus, SessionMode, SessionStatus } from '@prisma/client';
import { shuffle } from '../common/shuffle';
import { STARTER_SOURCE } from '../common/starter-source';
import { PrismaService } from '../prisma/prisma.service';
import { EXAM_RULES } from './exam-rules';
import { readSnapshot, storedSnapshot } from './session-snapshot';
import { AnswerItemDto, StartSessionDto, SubmitDto } from './sessions.dto';

const GRACE_MS = 60_000; // tolerance for clock drift and late offline syncs

interface SessionLike {
  id: string;
  startedAt: Date;
  durationSec: number;
  mode: SessionMode;
}

@Injectable()
export class SessionsService {
  constructor(private prisma: PrismaService) {}

  async start(userId: string, dto: StartSessionDto) {
    const exam = dto.exam.toUpperCase();
    const rule = EXAM_RULES[exam];
    if (!rule) throw new BadRequestException(`Unsupported exam "${dto.exam}"`);
    const body = await this.prisma.examBody.findUnique({ where: { code: exam }, include: { subjects: true } });
    if (!body) throw new NotFoundException(`${exam} is not set up yet`);

    const codes = [...new Set(dto.subjects.map((s) => s.toUpperCase()))];
    if (codes.length < rule.minSubjects || codes.length > rule.maxSubjects) {
      throw new BadRequestException(`${exam} needs ${rule.minSubjects === rule.maxSubjects ? rule.minSubjects : `${rule.minSubjects}-${rule.maxSubjects}`} subject(s)`);
    }
    for (const c of rule.compulsory ?? []) {
      if (!codes.includes(c)) throw new BadRequestException(`${c} is compulsory for ${exam}`);
    }
    const subjects = codes.map((c) => {
      const s = body.subjects.find((x) => x.code === c);
      if (!s) throw new BadRequestException(`Unknown subject "${c}" for ${exam}`);
      return s;
    });

    // Sample PUBLISHED questions per subject (fine up to tens of thousands of rows per subject).
    const picked: { subject: (typeof subjects)[number]; ids: string[] }[] = [];
    for (const subject of subjects) {
      const year = this.questionYear(dto, subject.code);
      const requestedPracticeCount = dto.mode === SessionMode.PRACTICE
        ? dto.questionCounts?.[subject.code] ?? dto.perSubject
        : undefined;
      const want = requestedPracticeCount ?? rule.perSubject?.[subject.code] ?? dto.perSubject ?? rule.defaultPerSubject;
      const maxPracticeCount = subject.code === 'ENG' ? 60 : 40;
      if (!Number.isInteger(want) || want < 1 || want > 100 ||
          (requestedPracticeCount !== undefined && want > maxPracticeCount)) {
        const maximum = requestedPracticeCount !== undefined ? maxPracticeCount : 100;
        throw new BadRequestException(`Question count for ${subject.name} must be between 1 and ${maximum}`);
      }
      const pool = await this.prisma.question.findMany({
        where: { subjectId: subject.id, status: QuestionStatus.PUBLISHED, ...(year ? { year } : {}) },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { id: true },
      });
      if (!pool.length) throw new UnprocessableEntityException(`No published questions yet for ${subject.name}`);
      const poolIds = pool.map((p) => p.id);
      picked.push({ subject, ids: (dto.shuffleQuestions === false ? poolIds : shuffle(poolIds)).slice(0, want) });
    }

    const durationSec = dto.durationMinutes ? dto.durationMinutes * 60 : rule.durationSec;
    let position = 0;
    const rows = picked.flatMap((p) =>
      p.ids.map((questionId) => ({ questionId, subjectId: p.subject.id, position: ++position })),
    );
    const questions = await this.prisma.question.findMany({
      where: { id: { in: rows.map((r) => r.questionId) } },
      select: { id: true, stem: true, imageUrl: true, explanation: true, source: true, options: { orderBy: { label: 'asc' }, select: { label: true, text: true, isCorrect: true } } },
    });
    const byId = new Map(questions.map((q) => [q.id, {
      ...q,
      options: dto.shuffleOptions ? shuffle(q.options) : q.options,
    }]));
    const session = await this.prisma.examSession.create({
      data: {
        userId, examBodyId: body.id, mode: dto.mode, durationSec, totalQuestions: rows.length,
        questions: { create: rows.map((r) => ({ ...r, snapshot: storedSnapshot(byId.get(r.questionId)) })) },
      },
    });

    // Only the question text and choices are returned to the student.
    const posOf = new Map(rows.map((r) => [r.questionId, r.position]));

    return {
      sessionId: session.id,
      exam,
      mode: session.mode,
      startedAt: session.startedAt,
      deadline: new Date(session.startedAt.getTime() + durationSec * 1000),
      durationSec,
      subjects: picked.map((p) => ({
        code: p.subject.code,
        name: p.subject.name,
        questions: p.ids.map((id) => {
          const q = byId.get(id);
          return { id, position: posOf.get(id), stem: q.stem, imageUrl: q.imageUrl, ...(q.source === STARTER_SOURCE ? { isStarter: true } : {}), options: q.options.map(({ label, text }) => ({ label, text })), ...(session.mode === SessionMode.PRACTICE ? { correctLabel: q.options.find((option) => option.isCorrect)?.label ?? null, explanation: q.explanation } : {}) };
        }),
      })),
    };
  }

  /** Fetches a question pack for an explicitly requested offline practice or exam. */
  async offlinePack(dto: StartSessionDto) {
    if (dto.mode !== SessionMode.PRACTICE && dto.mode !== SessionMode.EXAM) {
      throw new BadRequestException('Choose practice or exam mode for the offline pack.');
    }
    const exam = dto.exam.toUpperCase();
    const rule = EXAM_RULES[exam];
    if (!rule) throw new BadRequestException(`Unsupported exam "${dto.exam}"`);
    const body = await this.prisma.examBody.findUnique({ where: { code: exam }, include: { subjects: true } });
    if (!body) throw new NotFoundException(`${exam} is not set up yet`);
    const codes = [...new Set(dto.subjects.map((s) => s.toUpperCase()))];
    if (codes.length < rule.minSubjects || codes.length > rule.maxSubjects) throw new BadRequestException(`${exam} needs ${rule.minSubjects === rule.maxSubjects ? rule.minSubjects : `${rule.minSubjects}-${rule.maxSubjects}`} subject(s)`);
    for (const c of rule.compulsory ?? []) if (!codes.includes(c)) throw new BadRequestException(`${c} is compulsory for ${exam}`);
    const subjects = codes.map((code) => {
      const subject = body.subjects.find((item) => item.code === code);
      if (!subject) throw new BadRequestException(`Unknown subject "${code}" for ${exam}`);
      return subject;
    });
    const picked: { subject: (typeof subjects)[number]; ids: string[] }[] = [];
    for (const subject of subjects) {
      const year = this.questionYear(dto, subject.code);
      const requestedPracticeCount = dto.mode === SessionMode.PRACTICE
        ? dto.questionCounts?.[subject.code] ?? dto.perSubject
        : undefined;
      const want = requestedPracticeCount ?? rule.perSubject?.[subject.code] ?? dto.perSubject ?? rule.defaultPerSubject;
      const max = requestedPracticeCount !== undefined ? (subject.code === 'ENG' ? 60 : 40) : 100;
      if (!Number.isInteger(want) || want < 1 || want > max) {
        throw new BadRequestException(`Question count for ${subject.name} must be between 1 and ${max}`);
      }
      const pool = await this.prisma.question.findMany({
        where: { subjectId: subject.id, status: QuestionStatus.PUBLISHED, ...(year ? { year } : {}) },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], select: { id: true },
      });
      if (!pool.length) throw new UnprocessableEntityException(`No published questions yet for ${subject.name}`);
      const ids = pool.map((item) => item.id);
      picked.push({ subject, ids: (dto.shuffleQuestions === false ? ids : shuffle(ids)).slice(0, want) });
    }
    const rows = picked.flatMap((item) => item.ids.map((id) => ({ id, subject: item.subject })));
    const questions = await this.prisma.question.findMany({
      where: { id: { in: rows.map((row) => row.id) } },
      select: { id: true, stem: true, imageUrl: true, explanation: true, source: true, options: { orderBy: { label: 'asc' }, select: { label: true, text: true, isCorrect: true } } },
    });
    const byId = new Map(questions.map((question) => [question.id, question]));
    const durationSec = dto.durationMinutes ? dto.durationMinutes * 60 : rule.durationSec;
    let position = 0;
    return {
      exam, mode: dto.mode, durationSec,
      subjects: picked.map((item) => ({ code: item.subject.code, name: item.subject.name, questions: item.ids.flatMap((id) => {
        const question = byId.get(id);
        if (!question) return [];
        position++;
        const options = dto.shuffleOptions ? shuffle(question.options) : question.options;
        return [{ id, position, stem: question.stem, imageUrl: question.imageUrl,
          ...(question.source === STARTER_SOURCE ? { isStarter: true } : {}),
          options: options.map(({ label, text }) => ({ label, text })),
          // The offline exam runner needs this answer key to calculate its result
          // without a server. The endpoint is authenticated and only returns a
          // pack when the user explicitly asks to save one for this device.
          correctLabel: options.find((option) => option.isCorrect)?.label ?? null,
          explanation: question.explanation }];
      }) })),
    };
  }

  /** Batched, idempotent answer sync: safe to replay from an offline queue. */
  async syncAnswers(userId: string, sessionId: string, items: AnswerItemDto[]) {
    const session = await this.owned(userId, sessionId);
    if (session.status === SessionStatus.SUBMITTED) throw new ConflictException('This exam has already been submitted');
    return this.applyAnswers(session, items);
  }

  async submit(userId: string, sessionId: string, dto: SubmitDto) {
    const session = await this.owned(userId, sessionId);
    if (session.status === SessionStatus.SUBMITTED) return this.buildResult(sessionId); // idempotent
    if (dto.answers?.length) await this.applyAnswers(session, dto.answers);
    const result = await this.buildResult(sessionId);
    const submittedAt = new Date();
    await this.prisma.examSession.updateMany({
      where: { id: sessionId, status: SessionStatus.IN_PROGRESS },
      data: { status: SessionStatus.SUBMITTED, submittedAt, score: result.totalScore },
    });
    return { ...result, status: SessionStatus.SUBMITTED, submittedAt };
  }

  async result(userId: string, sessionId: string) {
    const session = await this.owned(userId, sessionId);
    if (session.status !== SessionStatus.SUBMITTED) throw new ConflictException('Submit the exam to see the result');
    return this.buildResult(sessionId);
  }

  history(userId: string) {
    return this.prisma.examSession.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: 50,
      select: {
        id: true, mode: true, status: true, startedAt: true, submittedAt: true, score: true, totalQuestions: true,
        examBody: { select: { code: true } },
      },
    });
  }

  /** Restore a session and its saved answers on another device. */
  async resume(userId: string, sessionId: string) {
    const session = await this.owned(userId, sessionId);
    if (session.status === SessionStatus.SUBMITTED) {
      return { sessionId, status: session.status };
    }
    const data = await this.prisma.examSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: {
        examBody: true,
        answers: true,
        questions: {
          orderBy: { position: 'asc' },
          include: {
            subject: true,
            question: { include: { options: { orderBy: { label: 'asc' }, select: { label: true, text: true, isCorrect: true } } } },
          },
        },
      },
    });
    const subjects = new Map<string, { code: string; name: string; questions: any[] }>();
    for (const row of data.questions) {
      if (!subjects.has(row.subjectId)) {
        subjects.set(row.subjectId, { code: row.subject.code, name: row.subject.name, questions: [] });
      }
      const { stem, imageUrl, options, source, explanation } = readSnapshot(row.snapshot, row.question);
      subjects.get(row.subjectId).questions.push({
        id: row.questionId, stem, imageUrl, ...(source === STARTER_SOURCE ? { isStarter: true } : {}), options: options.map(({ label, text }) => ({ label, text })), position: row.position,
        ...(data.mode === SessionMode.PRACTICE ? { correctLabel: options.find(option => option.isCorrect)?.label ?? null, explanation } : {}),
      });
    }
    return {
      sessionId, status: data.status, exam: data.examBody.code, mode: data.mode,
      startedAt: data.startedAt, durationSec: data.durationSec,
      deadline: new Date(data.startedAt.getTime() + data.durationSec * 1000),
      subjects: [...subjects.values()],
      answers: data.answers.map((a) => ({
        questionId: a.questionId, optionLabel: a.optionLabel, flagged: a.flagged, clientUpdatedAt: a.clientUpdatedAt,
      })),
    };
  }

  /** Returns an owner's exact in-progress session for encrypted local caching. */
  async offlineSessionPack(userId: string, sessionId: string) {
    const session = await this.owned(userId, sessionId);
    if (session.status !== SessionStatus.IN_PROGRESS) {
      throw new ConflictException('Only an in-progress session can be cached for offline use');
    }
    const data = await this.prisma.examSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: {
        examBody: true,
        questions: {
          orderBy: { position: 'asc' },
          include: {
            subject: true,
            question: { include: { options: { orderBy: { label: 'asc' }, select: { label: true, text: true, isCorrect: true } } } },
          },
        },
      },
    });
    const subjects = new Map<string, { code: string; name: string; questions: any[] }>();
    for (const row of data.questions) {
      if (!subjects.has(row.subjectId)) subjects.set(row.subjectId, { code: row.subject.code, name: row.subject.name, questions: [] });
      const snapshot = readSnapshot(row.snapshot, row.question);
      subjects.get(row.subjectId)!.questions.push({
        id: row.questionId,
        position: row.position,
        stem: snapshot.stem,
        imageUrl: snapshot.imageUrl,
        options: snapshot.options.map(({ label, text }) => ({ label, text })),
        correctLabel: snapshot.options.find((option) => option.isCorrect)?.label ?? null,
        explanation: snapshot.explanation,
      });
    }
    return {
      sessionId,
      exam: data.examBody.code,
      mode: data.mode,
      startedAt: data.startedAt,
      deadline: new Date(data.startedAt.getTime() + data.durationSec * 1000),
      durationSec: data.durationSec,
      subjects: [...subjects.values()],
    };
  }

  // ---------------------------------------------------------------- internals

  private questionYear(dto: StartSessionDto, subjectCode: string): number | undefined {
    const year = dto.questionYears?.[subjectCode] ?? dto.year;
    if (year !== undefined && (!Number.isInteger(year) || year < 1978 || year > 2100)) {
      throw new BadRequestException(`Question year for ${subjectCode} must be between 1978 and 2100`);
    }
    return year;
  }

  private async owned(userId: string, id: string) {
    const s = await this.prisma.examSession.findUnique({ where: { id } });
    if (!s || s.userId !== userId) throw new NotFoundException('Session not found');
    return s;
  }

  private async applyAnswers(session: SessionLike, items: AnswerItemDto[]) {
    if (!items.length) return { accepted: 0, ignored: 0, rejected: [], feedback: [] };
    const deadline = session.startedAt.getTime() + session.durationSec * 1000 + GRACE_MS;

    const sq = await this.prisma.sessionQuestion.findMany({
      where: { sessionId: session.id },
      select: {
        questionId: true, snapshot: true,
        question: { select: { stem: true, imageUrl: true, explanation: true, options: { select: { label: true, text: true, isCorrect: true } } } },
      },
    });
    const allowed = new Set(sq.map((x) => x.questionId));
    const snapshots = new Map(sq.map((row) => [row.questionId, readSnapshot(row.snapshot, row.question)]));
    const labels = new Map<string, Set<string>>();
    const correct = new Map<string, string>();
    for (const [id, snapshot] of snapshots) {
      labels.set(id, new Set(snapshot.options.map((o) => o.label)));
      const right = snapshot.options.find((o) => o.isCorrect);
      if (right) correct.set(id, right.label);
    }
    const existing = await this.prisma.sessionAnswer.findMany({
      where: { sessionId: session.id, questionId: { in: [...new Set(items.map((item) => item.questionId))] } },
    });
    const lastSeen = new Map(existing.map((e) => [e.questionId, e.clientUpdatedAt.getTime()]));

    const writes = [];
    const rejected: { questionId: string; reason: string }[] = [];
    const applied: AnswerItemDto[] = [];
    const practiceAnswers = new Map<string, AnswerItemDto>();
    let ignored = 0;

    // Use a consistent question order across batches and apply each question's edits oldest first.
    const ordered = [...items].sort((a, b) =>
      a.questionId.localeCompare(b.questionId) || Date.parse(a.clientUpdatedAt) - Date.parse(b.clientUpdatedAt));
    for (const item of ordered) {
      const t = Date.parse(item.clientUpdatedAt);
      if (!allowed.has(item.questionId)) { rejected.push({ questionId: item.questionId, reason: 'not_in_session' }); continue; }
      if (item.optionLabel && !labels.get(item.questionId)?.has(item.optionLabel)) { rejected.push({ questionId: item.questionId, reason: 'invalid_option' }); continue; }
      if (t > deadline) { rejected.push({ questionId: item.questionId, reason: 'after_deadline' }); continue; }
      // Return practice feedback on a replay as well, including after a lost response.
      if (item.optionLabel) practiceAnswers.set(item.questionId, item);
      else practiceAnswers.delete(item.questionId);
      if ((lastSeen.get(item.questionId) ?? -1) >= t) { ignored++; continue; } // stale or replayed
      lastSeen.set(item.questionId, t);

      const when = new Date(t);
      // The conditional update keeps a concurrent older request from replacing a newer edit.
      writes.push(
        this.prisma.sessionAnswer.createMany({
          data: [{
            sessionId: session.id, questionId: item.questionId, optionLabel: item.optionLabel ?? null,
            flagged: item.flagged ?? false, timeSpentMs: item.timeSpentMs ?? 0, clientUpdatedAt: when,
          }],
          skipDuplicates: true,
        }),
        this.prisma.sessionAnswer.updateMany({
          where: { sessionId: session.id, questionId: item.questionId, clientUpdatedAt: { lt: when } },
          data: {
            ...(item.optionLabel !== undefined ? { optionLabel: item.optionLabel } : {}),
            ...(item.flagged !== undefined ? { flagged: item.flagged } : {}),
            ...(item.timeSpentMs !== undefined ? { timeSpentMs: item.timeSpentMs } : {}),
            clientUpdatedAt: when,
          },
        }),
      );
      applied.push(item);
    }
    if (writes.length) {
      const counts = await this.prisma.$transaction(writes);
      for (let i = applied.length - 1; i >= 0; i--) {
        if (!counts[i * 2].count && !counts[i * 2 + 1].count) {
          applied.splice(i, 1);
          ignored++;
        }
      }
    }

    // Practice mode gives instant feedback; exam mode reveals nothing until submit.
    let feedback: { questionId: string; correct: boolean; correctLabel: string; explanation: string | null }[] = [];
    if (session.mode === SessionMode.PRACTICE) {
      const answered = [...practiceAnswers.values()];
      feedback = answered.map((a) => ({
        questionId: a.questionId,
        correct: correct.get(a.questionId) === a.optionLabel,
        correctLabel: correct.get(a.questionId),
        explanation: snapshots.get(a.questionId)?.explanation ?? null,
      }));
    }
    return { accepted: applied.length, ignored, rejected, feedback };
  }

  /** Score = per-subject percentage (0-100); total = sum of subjects (JAMB: out of 400). */
  private async buildResult(sessionId: string) {
    const s = await this.prisma.examSession.findUniqueOrThrow({
      where: { id: sessionId },
      include: {
        examBody: true,
        answers: true,
        questions: {
          orderBy: { position: 'asc' },
          include: { subject: true, question: { include: { options: { orderBy: { label: 'asc' } } } } },
        },
      },
    });
    const answers = new Map(s.answers.map((a) => [a.questionId, a]));
    const bySubject = new Map<string, { code: string; name: string; correct: number; total: number }>();

    const review = s.questions.map((sq) => {
      const a = answers.get(sq.questionId);
      const snapshot = readSnapshot(sq.snapshot, sq.question);
      const right = snapshot.options.find((o) => o.isCorrect);
      const isCorrect = !!a?.optionLabel && a.optionLabel === right?.label;
      const b = bySubject.get(sq.subjectId) ?? { code: sq.subject.code, name: sq.subject.name, correct: 0, total: 0 };
      b.total++;
      if (isCorrect) b.correct++;
      bySubject.set(sq.subjectId, b);
      return {
        position: sq.position,
        questionId: sq.questionId,
        subject: sq.subject.code,
        stem: snapshot.stem,
        imageUrl: snapshot.imageUrl,
        options: snapshot.options.map((o) => ({ label: o.label, text: o.text })),
        yourAnswer: a?.optionLabel ?? null,
        correctAnswer: right?.label ?? null,
        isCorrect,
        flagged: a?.flagged ?? false,
        explanation: snapshot.explanation,
      };
    });

    const subjects = [...bySubject.values()].map((b) => ({ ...b, score: Math.round((b.correct / b.total) * 100) }));
    return {
      sessionId,
      exam: s.examBody.code,
      mode: s.mode,
      status: s.status,
      startedAt: s.startedAt,
      submittedAt: s.submittedAt,
      totalScore: subjects.reduce((t, x) => t + x.score, 0),
      maxScore: subjects.length * 100,
      subjects,
      review,
    };
  }
}
