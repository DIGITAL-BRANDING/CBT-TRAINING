import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, QuestionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { QueryQuestionYearsDto, QueryQuestionsDto } from './questions.dto';
import { STARTER_SOURCE } from '../common/starter-source';

@Injectable()
export class QuestionsService {
  constructor(private prisma: PrismaService) {}

  private subjectWhere(q: { exam?: string; subject?: string; area?: QueryQuestionsDto['area'] }): Prisma.SubjectWhereInput {
    return {
      ...(q.subject ? { code: q.subject.toUpperCase() } : {}),
      ...(q.exam ? { examBody: { code: q.exam.toUpperCase() } } : {}),
      ...(q.area ? { OR: [
        { tracks: { has: 'GENERAL' } },
        q.area === 'OTHER' ? { tracks: { isEmpty: true } } : { tracks: { has: q.area } },
      ] } : {}),
    };
  }

  /** Past-question browsing. Correct answers are never included; use check() after the student answers. */
  async list(q: QueryQuestionsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: Prisma.QuestionWhereInput = {
      status: QuestionStatus.PUBLISHED,
      ...(q.year ? { year: q.year } : {}),
      ...(q.topicId ? { topicId: q.topicId } : {}),
      ...(q.difficulty ? { difficulty: q.difficulty } : {}),
      subject: this.subjectWhere(q),
    };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        orderBy: [{ year: 'desc' }, { createdAt: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, year: true, stem: true, imageUrl: true, difficulty: true, source: true,
          subject: { select: { code: true, name: true } },
          topic: { select: { id: true, name: true } },
          options: { orderBy: { label: 'asc' }, select: { label: true, text: true } },
        },
      }),
    ]);
    return { items: items.map(({ source, ...item }) => ({ ...item, ...(source === STARTER_SOURCE ? { isStarter: true } : {}) })), page, limit, total };
  }

  async years(q: QueryQuestionYearsDto) {
    const rows = await this.prisma.question.findMany({
      where: { status: QuestionStatus.PUBLISHED, year: { not: null }, subject: this.subjectWhere(q) },
      select: { year: true }, distinct: ['year'], orderBy: { year: 'desc' },
    });
    return { years: rows.map(row => row.year).filter((year): year is number => year !== null) };
  }

  async check(id: string, label: string) {
    const q = await this.prisma.question.findFirst({
      where: { id, status: QuestionStatus.PUBLISHED },
      select: { explanation: true, options: { select: { label: true, isCorrect: true } } },
    });
    if (!q) throw new NotFoundException('Question not found');
    const correct = q.options.find((o) => o.isCorrect);
    return { correct: correct?.label === label, correctLabel: correct?.label ?? null, explanation: q.explanation };
  }

  async setStatus(id: string, status: QuestionStatus) {
    try {
      return await this.prisma.question.update({ where: { id }, data: { status }, select: { id: true, status: true } });
    } catch {
      throw new NotFoundException('Question not found');
    }
  }
}
