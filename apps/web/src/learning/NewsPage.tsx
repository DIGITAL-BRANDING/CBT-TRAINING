import { useState } from 'react';
import { day, label, Status, Tabs, Title, useResource } from './shared';

export const NEWS_CATEGORIES = ['JAMB', 'WAEC', 'NECO', 'ADMISSION', 'SCHOLARSHIP', 'GENERAL'];
type Post = { id: string; title: string; category: string; summary: string; body: string; sourceName: string | null; sourceUrl: string | null; publishedAt: string };

export function NewsPage() {
  const [category, setCategory] = useState('ALL');
  const posts = useResource<Post[]>('/news' + (category === 'ALL' ? '' : '?category=' + category));
  return <div className="content-page directory-page">
    <Title eyebrow="EDUCATION NEWS" title="Nigerian education updates">Exam dates, admission notices and scholarships, with links to the official source.</Title>
    <Tabs value={category} onChange={setCategory} items={[['ALL', 'All'], ...NEWS_CATEGORIES.map(c => [c, c === 'JAMB' || c === 'WAEC' || c === 'NECO' ? c : label(c)] as [string, string])]}/>
    <Status error={posts.error}/>
    <div className="lc-list">
      {posts.data?.map(post => <article className="panel lc-news" key={post.id}>
        <small>{post.category} · {day(post.publishedAt)}</small><h2>{post.title}</h2><p>{post.summary}</p>
        <details><summary>Read more</summary><p className="lc-text">{post.body}</p>
          {post.sourceUrl && <p><a href={post.sourceUrl} target="_blank" rel="noopener noreferrer">Official source: {post.sourceName || new URL(post.sourceUrl).hostname}</a></p>}</details>
      </article>)}
      {posts.data && !posts.data.length && <div className="panel lc-empty"><p>No updates have been posted yet.</p></div>}
    </div>
  </div>;
}
