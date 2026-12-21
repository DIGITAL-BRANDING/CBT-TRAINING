/**
 * Default exam shapes. These are product defaults, not official rules:
 * confirm them against each board's current guidelines before launch.
 */
export interface ExamRule {
  durationSec: number;
  defaultPerSubject: number;
  perSubject?: Record<string, number>; // fixed counts for particular subject codes
  minSubjects: number;
  maxSubjects: number;
  compulsory?: string[];
}

export const EXAM_RULES: Record<string, ExamRule> = {
  JAMB: { durationSec: 7200, defaultPerSubject: 40, perSubject: { ENG: 60 }, minSubjects: 4, maxSubjects: 4, compulsory: ['ENG'] },
  WAEC: { durationSec: 5400, defaultPerSubject: 50, minSubjects: 1, maxSubjects: 9 },
  NECO: { durationSec: 5400, defaultPerSubject: 50, minSubjects: 1, maxSubjects: 9 },
};
