import { SessionMode, SessionStatus } from '@prisma/client';
import { SessionsService } from './sessions.service';
import { readSnapshot, storedSnapshot } from './session-snapshot';

const original = {
  stem: 'Original question', imageUrl: null, explanation: 'Original explanation',
  options: [{ label: 'A', text: 'First', isCorrect: true }, { label: 'B', text: 'Second', isCorrect: false }],
};
const edited = {
  ...original, stem: 'Edited question', explanation: 'Edited explanation',
  options: [{ label: 'A', text: 'First', isCorrect: false }, { label: 'B', text: 'Second', isCorrect: true }],
};

describe('session snapshots', () => {
  it('keeps the original question and marking data when the bank changes', () => {
    const snapshot = storedSnapshot(original);
    expect(readSnapshot(snapshot as any, edited)).toEqual(original);
    expect(readSnapshot(null, edited)).toEqual(edited);
  });

  it('restores questions without exposing marking data', async () => {
    const session = { id: 'session', userId: 'student', status: SessionStatus.IN_PROGRESS, startedAt: new Date(0), durationSec: 60 };
    const prisma = { examSession: {
      findUnique: jest.fn().mockResolvedValue(session),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        ...session, examBody: { code: 'JAMB' }, mode: SessionMode.EXAM, answers: [],
        questions: [{ questionId: 'q', subjectId: 's', position: 1, subject: { code: 'ENG', name: 'English' }, question: edited, snapshot: original }],
      }),
    } };
    const result = await new SessionsService(prisma as any).resume('student', 'session');
    if (!('subjects' in result)) throw new Error('Expected an active session');
    expect(result.subjects[0].questions[0]).toEqual({
      id: 'q', position: 1, stem: 'Original question', imageUrl: null,
      options: [{ label: 'A', text: 'First' }, { label: 'B', text: 'Second' }],
    });
    expect(JSON.stringify(result)).not.toContain('isCorrect');
  });

  it('marks queued practice answers against the snapshot and rejects late or unknown answers', async () => {
    const start = new Date('2026-01-01T00:00:00Z');
    const prisma = {
      examSession: { findUnique: jest.fn().mockResolvedValue({ id: 'session', userId: 'student', status: SessionStatus.IN_PROGRESS, startedAt: start, durationSec: 60, mode: SessionMode.PRACTICE }) },
      sessionQuestion: { findMany: jest.fn().mockResolvedValue([{ questionId: 'q', snapshot: original, question: edited }]) },
      sessionAnswer: {
        findMany: jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockReturnValue({ count: 1 }),
        updateMany: jest.fn().mockReturnValue({ count: 0 }),
      },
      $transaction: jest.fn(async operations => operations),
    };
    const result = await new SessionsService(prisma as any).syncAnswers('student', 'session', [
      { questionId: 'q', optionLabel: 'A', clientUpdatedAt: '2026-01-01T00:00:10Z' },
      { questionId: 'q', optionLabel: 'B', clientUpdatedAt: '2026-01-01T00:03:00Z' },
      { questionId: 'other', optionLabel: 'A', clientUpdatedAt: '2026-01-01T00:00:10Z' },
    ]);
    expect(result.accepted).toBe(1);
    expect(result.feedback[0]).toMatchObject({ correct: true, correctLabel: 'A', explanation: 'Original explanation' });
    expect(result.rejected).toEqual(expect.arrayContaining([
      { questionId: 'q', reason: 'after_deadline' }, { questionId: 'other', reason: 'not_in_session' },
    ]));
  });

  it('ignores replayed edits and concurrent updates that already won', async () => {
    const prisma = {
      examSession: { findUnique: jest.fn().mockResolvedValue({ id: 'session', userId: 'student', status: SessionStatus.IN_PROGRESS, startedAt: new Date(0), durationSec: 100, mode: SessionMode.EXAM }) },
      sessionQuestion: { findMany: jest.fn().mockResolvedValue([{ questionId: 'q', snapshot: original, question: edited }]) },
      sessionAnswer: {
        findMany: jest.fn().mockResolvedValue([{ questionId: 'q', clientUpdatedAt: new Date(1000) }]),
        createMany: jest.fn().mockReturnValue({ count: 0 }),
        updateMany: jest.fn().mockReturnValue({ count: 0 }),
      },
      $transaction: jest.fn(async operations => operations),
    };
    const result = await new SessionsService(prisma as any).syncAnswers('student', 'session', [
      { questionId: 'q', optionLabel: 'A', clientUpdatedAt: new Date(1000).toISOString() },
      { questionId: 'q', optionLabel: 'B', clientUpdatedAt: new Date(2000).toISOString() },
    ]);
    expect(result).toEqual({ accepted: 0, ignored: 2, rejected: [], feedback: [] });
  });
});
