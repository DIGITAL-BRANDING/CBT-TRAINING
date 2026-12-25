import { NewsCategory } from '@prisma/client';
import { insertDraftIfNew, parseNewsFeed, prepareNewsDraft, safeFeedUrl, type NewsFeedSource } from './news-ingestion';

const source: NewsFeedSource = { name: 'Official education desk', url: 'https://example.edu.ng/feed.xml', category: NewsCategory.GENERAL, expiresInDays: 30 };

describe('education news ingestion', () => {
  it('parses RSS fields and removes markup from titles without copying article descriptions', () => {
    const items = parseNewsFeed(`<rss><channel><item>
      <guid>item-1</guid><title><![CDATA[<b>Admission notice</b> &amp; update]]></title>
      <link>https://example.edu.ng/notices/1</link><description><![CDATA[<p>Full article body should not enter the draft.</p>]]></description>
      <pubDate>Mon, 02 Feb 2026 10:00:00 GMT</pubDate>
    </item></channel></rss>`);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ title: 'Admission notice & update', guid: 'item-1', url: 'https://example.edu.ng/notices/1' });
  });

  it('parses Atom alternate links and summaries', () => {
    const items = parseNewsFeed(`<feed xmlns="http://www.w3.org/2005/Atom"><entry>
      <id>tag:example.edu.ng,2026:item-2</id><title>Scholarship update</title>
      <link rel="self" href="https://example.edu.ng/feed"/><link rel="alternate" href="https://example.edu.ng/news/2"/>
      <summary>Short description.</summary><updated>2026-02-03T10:00:00Z</updated>
    </entry></feed>`);
    expect(items).toHaveLength(1);
    expect(items[0].url).toBe('https://example.edu.ng/news/2');
    expect(items[0].guid).toContain('item-2');
  });

  it('creates only unverified drafts and uses the required stable fallback deduplication hash', () => {
    const item = { title: 'WAEC examination schedule', url: 'https://example.edu.ng/news/waec' };
    const first = prepareNewsDraft({ ...source, category: NewsCategory.WAEC }, item, new Date('2026-02-01T00:00:00Z'));
    const second = prepareNewsDraft({ ...source, category: NewsCategory.WAEC }, item, new Date('2026-02-02T00:00:00Z'));
    expect(first.externalGuid).toMatch(/^sha256:[a-f0-9]{64}$/);
    expect(first.externalGuid).toBe(second.externalGuid);
    expect(first).toMatchObject({ status: 'DRAFT', isVerified: false, publishedAt: null, category: NewsCategory.WAEC });
    expect(first.summary).toContain('Read the linked source for full details.');
    expect(first.summary).not.toContain('Full article');
  });

  it('treats a unique externalGuid collision as skipped and never calls update', async () => {
    const create = jest.fn().mockRejectedValue({ code: 'P2002' });
    const db = { educationNews: { create } };
    const draft = prepareNewsDraft(source, { title: 'Admission update', guid: 'same-guid', url: 'https://example.edu.ng/a' });
    await expect(insertDraftIfNew(db, draft)).resolves.toBe('skipped');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0][0].data).toMatchObject({ status: 'DRAFT', isVerified: false });
    expect('update' in db.educationNews).toBe(false);
  });

  it('inserts a new draft once', async () => {
    const create = jest.fn().mockResolvedValue({ id: 'draft-1' });
    const draft = prepareNewsDraft(source, { title: 'Admission update', guid: 'unique-guid' });
    await expect(insertDraftIfNew({ educationNews: { create } }, draft)).resolves.toBe('inserted');
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('refuses local feeds and exam-board portals', () => {
    expect(() => safeFeedUrl('http://127.0.0.1/rss')).toThrow('Private IP feed addresses are not allowed.');
    expect(() => safeFeedUrl('https://portal.jamb.gov.ng/rss')).toThrow('Exam-board portals are not valid ingestion feeds.');
    expect(() => safeFeedUrl('https://results.waecdirect.org/rss')).toThrow('Exam-board portals are not valid ingestion feeds.');
  });
});
