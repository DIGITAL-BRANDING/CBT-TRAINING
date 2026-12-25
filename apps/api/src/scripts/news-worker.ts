import { PrismaClient, NewsCategory } from '@prisma/client';
import {
  assertPublicFeedUrl, insertDraftIfNew, NewsFeedSource, parseNewsFeed, prepareNewsDraft,
} from '../learning/news-ingestion';

const USER_AGENT = 'KindnessOne-EducationNewsWorker/1.0';
const MAX_FEED_BYTES = 2 * 1024 * 1024;
const MAX_SOURCES = 25;
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function parseSources(raw: string): unknown[] {
  const value = JSON.parse(raw);
  if (!Array.isArray(value) || value.length > MAX_SOURCES) throw new Error(`NEWS_SOURCES_JSON must be an array with no more than ${MAX_SOURCES} entries.`);
  return value;
}

function configuredSource(value: unknown): NewsFeedSource {
  if (!value || typeof value !== 'object') throw new Error('Feed entry must be an object.');
  const row = value as Record<string, unknown>;
  const name = typeof row.name === 'string' ? row.name.trim() : '';
  const url = typeof row.url === 'string' ? row.url.trim() : '';
  const category = typeof row.category === 'string' ? row.category.toUpperCase() : '';
  const expiresInDays = row.expiresInDays === undefined ? 30 : Number(row.expiresInDays);
  if (!name || name.length > 100) throw new Error('Feed name is required and must be at most 100 characters.');
  if (!url || url.length > 500) throw new Error('Feed URL is required and must be at most 500 characters.');
  if (!Object.values(NewsCategory).includes(category as NewsCategory)) throw new Error('Feed category is invalid.');
  if (!Number.isInteger(expiresInDays) || expiresInDays < 1 || expiresInDays > 365) throw new Error('expiresInDays must be between 1 and 365.');
  return { name, url, category: category as NewsCategory, expiresInDays };
}

async function fetchFeed(url: URL): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      let currentUrl = url;
      let response: Response;
      for (let redirects = 0; ; redirects++) {
        response = await fetch(currentUrl, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/atom+xml, application/rss+xml, application/xml, text/xml;q=0.9' },
          signal: controller.signal,
          redirect: 'manual',
        });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        if (redirects >= 4) throw new Error('Feed returned too many redirects.');
        const location = response.headers.get('location');
        if (!location) throw new Error('Feed redirect did not include a location.');
        await response.body?.cancel().catch(() => undefined);
        currentUrl = await assertPublicFeedUrl(new URL(location, currentUrl).toString());
      }
      if (!response.ok) throw new Error(`Feed returned HTTP ${response.status}.`);
      const length = Number(response.headers.get('content-length') || 0);
      if (length > MAX_FEED_BYTES) throw new Error('Feed is larger than the 2 MB limit.');
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length > MAX_FEED_BYTES) throw new Error('Feed is larger than the 2 MB limit.');
      return bytes.toString('utf8');
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(300 * attempt);
    } finally { clearTimeout(timeout); }
  }
  throw lastError instanceof Error ? lastError : new Error('Feed request failed.');
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const raw = process.env.NEWS_SOURCES_JSON;
  if (!raw?.trim()) throw new Error('NEWS_SOURCES_JSON is required.');
  const sources = parseSources(raw);
  const db = new PrismaClient();
  let fetched = 0, inserted = 0, skipped = 0, failed = 0, wouldInsert = 0;
  try {
    for (const rawSource of sources) {
      let sourceName = 'unconfigured source';
      try {
        const source = configuredSource(rawSource);
        sourceName = source.name;
        const url = await assertPublicFeedUrl(source.url);
        const xml = await fetchFeed(url);
        const items = parseNewsFeed(xml);
        fetched += items.length;
        for (const item of items) {
          try {
            const draft = prepareNewsDraft(source, item);
            if (dryRun) {
              const existing = await db.educationNews.findUnique({ where: { externalGuid: draft.externalGuid }, select: { id: true } });
              if (existing) skipped++; else wouldInsert++;
              continue;
            }
            if (await insertDraftIfNew(db, draft) === 'inserted') inserted++; else skipped++;
          } catch (error) {
            failed++;
            console.error(`[news-worker] item from ${sourceName} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
          }
        }
      } catch (error) {
        failed++;
        console.error(`[news-worker] source ${sourceName} failed: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  } finally { await db.$disconnect(); }
  console.log(`[news-worker] ${dryRun ? 'dry-run ' : ''}fetched=${fetched} inserted=${inserted} skipped=${skipped} failed=${failed}${dryRun ? ` wouldInsert=${wouldInsert}` : ''}`);
  if (failed > 0) process.exitCode = 1;
}

void main().catch(error => {
  console.error(`[news-worker] run failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exitCode = 1;
});
