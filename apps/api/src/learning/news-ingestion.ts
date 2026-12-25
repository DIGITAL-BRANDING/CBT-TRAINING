import { createHash } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { NewsCategory } from '@prisma/client';

export type NewsFeedSource = { name: string; url: string; category: NewsCategory; expiresInDays: number };
export type NewsFeedItem = { title: string; guid?: string; url?: string; publishedAt?: Date };
export type EducationNewsDraft = {
  title: string; slug: string; category: NewsCategory; summary: string; sourceName: string; sourceUrl: string;
  externalGuid: string; contentHash: string; status: 'DRAFT'; isVerified: false; publishedAt: null; expiresAt: Date;
};

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const categoryLabels: Record<NewsCategory, string> = {
  JAMB: 'JAMB', WAEC: 'WAEC', NECO: 'NECO', ADMISSION: 'Admission', SCHOLARSHIP: 'Scholarship', GENERAL: 'Education',
};

export function cleanNewsText(value: string): string {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<!--([\s\S]*?)-->/g, ' ')
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?\s*>|<\/(p|div|li|h[1-6])\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, decimal: string) => String.fromCodePoint(Number(decimal)))
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&apos;|&#39;/gi, "'")
    .replace(/\s+/g, ' ').trim();
}

function tagValue(block: string, names: string[]): string | undefined {
  for (const name of names) {
    const match = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}\\s*>`, 'i').exec(block);
    if (match) {
      const value = cleanNewsText(match[1]);
      if (value) return value;
    }
  }
  return undefined;
}

function feedLink(block: string): string | undefined {
  const links = [...block.matchAll(/<link\b([^>]*?)(?:\/>|>([\s\S]*?)<\/link\s*>)/gi)];
  for (const match of links) {
    const attributes = match[1] || '';
    const rel = /\brel\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1]?.toLowerCase();
    if (rel && rel !== 'alternate') continue;
    const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(attributes)?.[1];
    const candidate = cleanNewsText(href || match[2] || '');
    if (candidate) return candidate;
  }
  return undefined;
}

export function parseNewsFeed(xml: string): NewsFeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1\s*>/gi)].map(match => match[2]);
  return blocks.flatMap(block => {
    const title = tagValue(block, ['title']);
    if (!title) return [];
    const guid = tagValue(block, ['guid', 'id']);
    const url = feedLink(block) || tagValue(block, ['link']);
    const dateText = tagValue(block, ['pubDate', 'published', 'updated', 'dc:date']);
    const parsedDate = dateText ? new Date(dateText) : null;
    return [{ title: title.slice(0, 160), ...(guid ? { guid: guid.slice(0, 1000) } : {}), ...(url ? { url } : {}),
      ...(parsedDate && !Number.isNaN(parsedDate.getTime()) ? { publishedAt: parsedDate } : {}) }];
  });
}

export function safeFeedUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error('Feed URL is not a valid URL.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Only public HTTP(S) feed URLs are allowed.');
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if ([...url.searchParams.keys()].some(key => /token|api[_-]?key|secret|password|auth|signature/i.test(key))) {
    throw new Error('Feed URLs must not contain authentication secrets.');
  }
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || !host.includes('.')) {
    throw new Error('Private and local feed hosts are not allowed.');
  }
  // The worker never crawls exam portals. Curated press-release links may still be stored as references.
  const blockedExamPortals = ['jamb.gov.ng', 'jamb.org.ng', 'waec.org', 'waecdirect.org', 'waeconline.org.ng', 'neco.gov.ng'];
  if (blockedExamPortals.some(domain => host === domain || host.endsWith(`.${domain}`))) {
    throw new Error('Exam-board portals are not valid ingestion feeds. Configure a permitted RSS/Atom feed instead.');
  }
  if (isIP(host) && isPrivateAddress(host)) throw new Error('Private IP feed addresses are not allowed.');
  return url;
}

function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const [a, b] = address.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized === '::' || normalized === '::1' || normalized.startsWith('fc') || normalized.startsWith('fd') || normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) return true;
    const mapped = /::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized)?.[1];
    return mapped ? isPrivateAddress(mapped) : false;
  }
  return true;
}

export async function assertPublicFeedUrl(raw: string): Promise<URL> {
  const url = safeFeedUrl(raw);
  const addresses = await lookup(url.hostname, { all: true, verbatim: true });
  if (!addresses.length || addresses.some(entry => isPrivateAddress(entry.address))) throw new Error('Feed host resolved to a private or invalid address.');
  return url;
}

export function prepareNewsDraft(source: NewsFeedSource, item: NewsFeedItem, now = new Date()): EducationNewsDraft {
  const title = cleanNewsText(item.title).slice(0, 160);
  const sourceName = cleanNewsText(source.name).slice(0, 100);
  if (!title || !sourceName) throw new Error('Feed item needs a title and source name.');
  const sourceUrl = item.url || source.url;
  let parsedUrl: URL;
  try { parsedUrl = new URL(sourceUrl); } catch { throw new Error('Feed item URL is invalid.'); }
  if (!['http:', 'https:'].includes(parsedUrl.protocol) || parsedUrl.username || parsedUrl.password) throw new Error('Feed item URL must use HTTP(S).');
  if ([...parsedUrl.searchParams.keys()].some(key => /token|api[_-]?key|secret|password|auth|signature/i.test(key))) throw new Error('Feed item URL contains a sensitive query parameter.');
  const canonicalUrl = parsedUrl.toString();
  const rawGuid = cleanNewsText(item.guid || '');
  const sourceHost = new URL(source.url).hostname.toLowerCase();
  const externalGuid = rawGuid
    ? `${sourceName}:${sourceHost}:${rawGuid.length > 500 ? sha256(rawGuid) : rawGuid}`
    : `sha256:${sha256(`${sourceName}|${title}|${canonicalUrl}`)}`;
  const summary = `${categoryLabels[source.category]} update: ${title}. Read the linked source for full details.`.slice(0, 300);
  const contentHash = sha256(`${sourceName}|${source.category}|${title}|${summary}|${canonicalUrl}`);
  const slugBase = title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'education-update';
  const slug = `${slugBase}-${sha256(externalGuid).slice(0, 10)}`;
  // A feed can contain old headlines. Draft expiry is a review window measured from import,
  // not from the article's original publication date; otherwise a new draft can arrive expired.
  return { title, slug, category: source.category, summary, sourceName, sourceUrl: canonicalUrl, externalGuid, contentHash,
    status: 'DRAFT', isVerified: false, publishedAt: null,
    expiresAt: new Date(now.getTime() + source.expiresInDays * 24 * 60 * 60 * 1000) };
}

export async function insertDraftIfNew(db: { educationNews: { create(args: { data: EducationNewsDraft }): Promise<unknown> } }, draft: EducationNewsDraft): Promise<'inserted' | 'skipped'> {
  try { await db.educationNews.create({ data: draft }); return 'inserted'; }
  catch (error) {
    if (error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code === 'P2002') return 'skipped';
    throw error;
  }
}
