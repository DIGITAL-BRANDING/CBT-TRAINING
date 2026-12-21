import type { Session } from './types';

const IMAGE_CACHE = 'kindness-question-images-v1';

// Save question illustrations while the session is online, when browser storage permits.
export async function cacheQuestionImages(session: Session): Promise<void> {
  if (!('caches' in window) || !navigator.onLine) return;
  const urls = [...new Set(session.subjects.flatMap(s => s.questions.map(q => q.imageUrl).filter((url): url is string => !!url)))];
  if (!urls.length) return;
  const cache = await caches.open(IMAGE_CACHE);
  let next = 0;
  async function worker() {
    while (next < urls.length) {
      const value = urls[next++];
      try {
        const url = new URL(value, window.location.origin).href;
        if (await cache.match(url)) continue;
        const response = await fetch(url, { mode: 'no-cors' });
        if (response.ok || response.type === 'opaque') await cache.put(url, response);
      } catch { /* An unavailable illustration can still be loaded later. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, urls.length) }, worker));
}
