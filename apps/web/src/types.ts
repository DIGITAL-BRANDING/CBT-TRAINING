export type Mode = 'PRACTICE' | 'EXAM';
export type FeedbackLanguage = 'EN' | 'HA';
export interface User { id: string; name: string; email: string | null; phone: string | null; role: string; emailVerifiedAt?: string | null; phoneVerifiedAt?: string | null }
export interface AuthState { token: string; refreshToken: string; user: User; offline?: boolean }
export type StudyTrack = 'GENERAL' | 'SCIENCE' | 'ARTS' | 'COMMERCE' | 'TECHNICAL' | 'VOCATIONAL';
export interface Subject { id: string; code: string; name: string; tracks?: StudyTrack[]; questionCount?: number }
export interface ExamBody { id: string; code: string; name: string; subjects: Subject[] }
export interface Option { label: string; text: string }
export interface Question { id: string; position: number; stem: string; imageUrl: string | null; options: Option[]; isStarter?: boolean; correctLabel?: string | null; explanation?: string | null }
export interface SessionSubject { code: string; name: string; questions: Question[] }
export interface Session { sessionId: string; exam: string; mode: Mode; startedAt: string; deadline: string; durationSec: number; subjects: SessionSubject[]; feedbackLanguage?: FeedbackLanguage }
export interface Answer { questionId: string; optionLabel: string | null; flagged: boolean; clientUpdatedAt: string }
export interface Feedback { questionId: string; correct: boolean; correctLabel: string | null; explanation: string | null }
export interface Review { position: number; questionId: string; subject: string; stem: string; imageUrl?: string | null; options: Option[]; yourAnswer: string | null; correctAnswer: string | null; isCorrect: boolean; flagged: boolean; explanation: string | null }
export interface Result { sessionId: string; exam: string; mode: Mode; status: string; startedAt: string; submittedAt: string | null; totalScore: number; maxScore: number; subjects: { code: string; name: string; correct: number; total: number; score: number }[]; review: Review[] }
export interface HistoryItem { id: string; mode: Mode; status: string; startedAt: string; submittedAt: string | null; score: number | null; totalQuestions: number; examBody: { code: string } }
export interface SavedSession { key: string; userId: string; session: Session; answers: Record<string, Answer>; feedback: Record<string, Feedback>; pendingSubmit: boolean; result?: Result; provisionalResult?: boolean; offlinePractice?: boolean; syncError?: string }
export interface QueueItem { key: string; userId: string; sessionId: string; answer: Answer }
