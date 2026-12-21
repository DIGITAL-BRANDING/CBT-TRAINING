import { Prisma } from '@prisma/client';

export interface QuestionSnapshot {
  stem: string;
  imageUrl: string | null;
  explanation: string | null;
  source?: string | null;
  options: { label: string; text: string; isCorrect: boolean }[];
}

export function snapshotOf(question: QuestionSnapshot): QuestionSnapshot {
  return {
    stem: question.stem,
    imageUrl: question.imageUrl,
    explanation: question.explanation,
    ...(question.source !== undefined ? { source: question.source } : {}),
    options: question.options.map(({ label, text, isCorrect }) => ({ label, text, isCorrect })),
  };
}

export function storedSnapshot(question: QuestionSnapshot): Prisma.InputJsonValue {
  return snapshotOf(question) as unknown as Prisma.InputJsonValue;
}

export function readSnapshot(value: Prisma.JsonValue | null, fallback: QuestionSnapshot): QuestionSnapshot {
  return value ? value as unknown as QuestionSnapshot : snapshotOf(fallback);
}
