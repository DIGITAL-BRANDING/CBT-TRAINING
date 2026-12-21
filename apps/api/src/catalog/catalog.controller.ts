import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { QuestionStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private prisma: PrismaService) {}

  /** Exam bodies with their subjects (drives the subject pickers in every client). */
  @Get('exam-bodies')
  async examBodies() {
    const bodies = await this.prisma.examBody.findMany({
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true, subjects: { orderBy: { name: 'asc' }, select: {
        id: true, code: true, name: true, tracks: true,
        _count: { select: { questions: { where: { status: QuestionStatus.PUBLISHED } } } },
      } } },
    });
    return bodies.map(body => ({ ...body, subjects: body.subjects.map(({ _count, ...subject }) => ({
      ...subject, questionCount: _count.questions,
    })) }));
  }

  @Get('subjects/:id/topics')
  topics(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.topic.findMany({ where: { subjectId: id }, orderBy: { name: 'asc' }, select: { id: true, name: true } });
  }
}
