// Pure functions only (no Nest, no DB) so they are trivial to unit-test.
import { createHash } from 'node:crypto';

export const REQUIRED_HEADERS = ['exam_body', 'subject', 'question', 'option_a', 'option_b', 'correct'];
export const OPTIONAL_HEADERS = [
  'topic', 'year', 'type', 'option_c', 'option_d', 'option_e',
  'explanation', 'difficulty', 'image_url', 'external_id', 'source',
];

export type RawRow = Record<string, string>;
export type DifficultyName = 'EASY' | 'MEDIUM' | 'HARD';

export interface ParsedQuestion {
  examBody: string;
  subject: string; // code or name; resolved against the DB later
  topic?: string;
  year?: number;
  stem: string;
  options: { label: string; text: string; isCorrect: boolean }[];
  explanation?: string;
  difficulty: DifficultyName;
  imageUrl?: string;
  externalId?: string;
  source?: string;
}

// Plain shape (not a discriminated union) so narrowing works even with strictNullChecks off.
export interface RowResult {
  ok: boolean;
  value?: ParsedQuestion;
  errors?: string[];
}

const LABELS = ['A', 'B', 'C', 'D', 'E'];

export function normalizeHeader(h: string): string {
  const normalized = h.trim().toLowerCase().replace(/[\s-]+/g, '_');
  const aliases: Record<string, string> = {
    exam_year: 'year',
    question_text: 'question',
    correct_option: 'correct',
  };
  return aliases[normalized] ?? normalized;
}

export function normalizeText(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

export function missingHeaders(headers: string[]): string[] {
  const have = new Set(headers);
  return REQUIRED_HEADERS.filter((h) => !have.has(h));
}

export function validateRow(raw: RawRow, now: Date = new Date()): RowResult {
  const errors: string[] = [];
  const g = (k: string) => (raw[k] ?? '').toString().trim();

  const examBody = g('exam_body').toUpperCase();
  if (!examBody) errors.push('exam_body is required');

  const subject = g('subject');
  if (!subject) errors.push('subject is required');

  const stem = normalizeText(g('question'));
  if (stem.length < 5) errors.push('question must be at least 5 characters');

  const type = g('type').toLowerCase();
  if (type && type !== 'mcq') errors.push(`type "${type}" is not supported yet (only mcq)`);

  let year: number | undefined;
  const y = g('year');
  if (y) {
    const n = Number(y);
    if (!Number.isInteger(n) || n < 1978 || n > now.getFullYear() + 1) errors.push(`year "${y}" is invalid`);
    else year = n;
  }

  const texts = LABELS.map((l) => normalizeText(g('option_' + l.toLowerCase())));
  let last = -1;
  texts.forEach((t, i) => { if (t) last = i; });
  const used = texts.slice(0, last + 1);
  if (used.some((t) => !t)) errors.push('options must be filled in order without gaps (A, B, C, ...)');
  const filled = used.filter(Boolean);
  if (filled.length < 2) errors.push('at least two options are required');
  if (new Set(filled.map((t) => t.toLowerCase())).size !== filled.length) errors.push('options must be different from each other');

  const correct = g('correct').toUpperCase();
  if (!/^[A-E]$/.test(correct)) errors.push('correct must be a single letter A-E');
  else if (!texts[LABELS.indexOf(correct)]) errors.push(`correct "${correct}" points to an empty option`);

  let difficulty: DifficultyName = 'MEDIUM';
  const d = g('difficulty').toUpperCase();
  if (d) {
    if (d === 'EASY' || d === 'MEDIUM' || d === 'HARD') difficulty = d;
    else errors.push(`difficulty "${d.toLowerCase()}" must be easy, medium or hard`);
  }

  const imageUrl = g('image_url');
  if (imageUrl && !/^(https?:\/\/|\/)/i.test(imageUrl)) errors.push('image_url must start with http://, https:// or /');

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    value: {
      examBody,
      subject,
      topic: g('topic') || undefined,
      year,
      stem,
      options: used.map((text, i) => ({ label: LABELS[i], text, isCorrect: LABELS[i] === correct })),
      explanation: g('explanation') || undefined,
      difficulty,
      imageUrl: imageUrl || undefined,
      externalId: g('external_id') || undefined,
      source: g('source') || undefined,
    },
  };
}

/** Stable identity of a question: re-importing the same file updates instead of duplicating. */
export function fingerprint(examBody: string, subjectCode: string, year: number | undefined, stem: string): string {
  const key = [examBody, subjectCode, year ?? '', normalizeText(stem).toLowerCase()].join('|');
  return createHash('sha1').update(key).digest('hex');
}
