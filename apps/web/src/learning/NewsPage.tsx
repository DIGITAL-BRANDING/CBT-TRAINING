import { useState } from 'react';
import { day, label, Status, Tabs, Title, useResource } from './shared';

export const NEWS_CATEGORIES = ['JAMB', 'WAEC', 'NECO', 'ADMISSION', 'SCHOLARSHIP', 'GENERAL'];
export type Post = { id: string; slug: string; title: string; category: string; summary: string; sourceName: string | null; sourceUrl: string | null; publishedAt: string; expiresAt: string | null };

export function NewsPage() {
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const params = new URLSearchParams();
  if (category !== 'ALL') params.set('category', category);
  if (activeSearch) params.set('search', activeSearch);
  const query = params.toString();
  const posts = useResource<Post[]>('/news' + (query ? '?' + query : ''));
  return <div className="content-page directory-page">
    <Title eyebrow="EDUCATION NEWS" title="Nigerian education updates">Exam dates, admission notices and scholarships, with links to the official source.</Title>
    <Tabs value={category} onChange={setCategory} items={[['ALL', 'All'], ...NEWS_CATEGORIES.map(c => [c, c === 'JAMB' || c === 'WAEC' || c === 'NECO' ? c : label(c)] as [string, string])]}/>
    <form className="lc-news-search" onSubmit={event => { event.preventDefault(); setActiveSearch(search.trim()); }}>
      <label className="control-field"><input aria-label="Search education news" type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search headlines and summaries"/></label>
      <button className="button secondary" type="submit">Search</button>
      {activeSearch && <button className="text-button" type="button" onClick={() => { setSearch(''); setActiveSearch(''); }}>Clear</button>}
    </form>
    <Status error={posts.error}/>
    <div className="lc-list">
      {posts.data?.map(post => <article className="panel lc-news" key={post.id}>
        <small>{label(post.category)} · {day(post.publishedAt)}{post.sourceName ? ` · ${post.sourceName}` : ''}</small><h2>{post.title}</h2><p>{post.summary}</p>
        {post.sourceUrl && <p><a href={post.sourceUrl} target="_blank" rel="noopener noreferrer">Read the source{post.sourceName ? ` · ${post.sourceName}` : ''}</a></p>}
      </article>)}
      {posts.data && !posts.data.length && <div className="panel lc-empty"><p>No updates have been posted yet.</p></div>}
    </div>
  </div>;
}
