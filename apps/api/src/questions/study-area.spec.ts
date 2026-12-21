import { QuestionsService } from './questions.service';
import { QueryQuestionsDto } from './questions.dto';
import { validate } from 'class-validator';

describe('study area question filters', () => {
  it('includes general subjects with the chosen area', async () => {
    const prisma = {
      question: { count: jest.fn().mockReturnValue(0), findMany: jest.fn().mockReturnValue([]) },
      $transaction: jest.fn(async operations => operations),
    };
    await new QuestionsService(prisma as any).list({ exam: 'WAEC', area: 'SCIENCE' });
    expect(prisma.question.count).toHaveBeenCalledWith({ where: {
      status: 'PUBLISHED', subject: { examBody: { code: 'WAEC' }, OR: [
        { tracks: { has: 'GENERAL' } }, { tracks: { has: 'SCIENCE' } },
      ] },
    } });
  });

  it('validates area names', async () => {
    const dto = Object.assign(new QueryQuestionsDto(), { area: 'UNKNOWN' });
    expect((await validate(dto)).map(e => e.property)).toContain('area');
    Object.assign(dto, { area: 'OTHER' });
    expect(await validate(dto)).toHaveLength(0);
  });
});
