export type FeedbackLanguage = 'EN' | 'HA';

const key = (userId: string) => `kindness-feedback-language:${userId}`;

export function readFeedbackLanguage(userId?: string): FeedbackLanguage {
  if (!userId) return 'EN';
  try { return localStorage.getItem(key(userId)) === 'HA' ? 'HA' : 'EN'; }
  catch { return 'EN'; }
}

export function saveFeedbackLanguage(userId: string | undefined, language: FeedbackLanguage) {
  if (!userId) return;
  try { localStorage.setItem(key(userId), language); } catch { /* Keep the selected language for this visit. */ }
}
