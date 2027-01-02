import { useEffect, useMemo, useState } from 'react';
import { api, messageOf } from '../api';
import { BrandMark, Icon } from '../visuals';
import { usePortalContent } from '../PortalProvider';
import { ThemeSwitcher } from '../ThemeSwitcher';
import { SiteFooter } from '../SiteFooter';
import { day, label } from './shared';
import { NEWS_CATEGORIES, type Post } from './NewsPage';
import './learning.css';

type PublicNewsProps = { signedIn: boolean; onStart: () => void; onSignIn: () => void; onWorkspace: () => void; onExam: (code: string) => void };

function MediaHeader({ signedIn, onStart, onSignIn, onWorkspace, onExam }: PublicNewsProps) {
  const { settings } = usePortalContent();
  return <header className="landing-header media-header"><div className="landing-wide landing-nav-wrap">
    <a className="landing-brand" href="#/" aria-label={settings.siteName + ' home'}><BrandMark size={35}/><span><strong>{settings.siteName}</strong></span></a>
    <nav className="media-nav" aria-label="Main navigation"><a href="#/">Home</a><button onClick={() => onExam('WAEC')}>WAEC</button><button onClick={() => onExam('NECO')}>NECO</button><button onClick={() => onExam('JAMB')}>JAMB</button><a href="#/practice">Practice</a><a className="active" href="#/news">News</a><a href="#/downloads">Downloads</a></nav>
    <div className="landing-nav-actions"><ThemeSwitcher compact/>{!signedIn && <button className="landing-outline" onClick={onSignIn}>Sign in</button>}<button className="landing-solid" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Workspace' : 'Get started'}</button></div>
    <div className="media-mobile-actions"><ThemeSwitcher compact/>{!signedIn && <button className="landing-outline" onClick={onSignIn}>Sign in</button>}<button className="landing-solid" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Workspace' : 'Get started'}</button></div>
  </div></header>;
}

const PAGE_SIZE = 12;
const OFFLINE_NEWS_PATH = '/news?page=1&limit=100';

export function NewsHighlights() {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api<Post[]>('/news?page=1&limit=100').then(value => { if (active) setPosts(value.slice(0, 3)); }).catch(e => { if (active) { setError(messageOf(e)); setPosts([]); } });
    return () => { active = false; };
  }, []);
  return <section className="landing-section media-highlights"><div className="landing-wide">
    <div className="section-heading-row"><div><span className="landing-kicker">EDUCATION NEWSROOM</span><h2>Latest education news</h2><p>Updates on exams, admissions and scholarships from our configured news sources.</p></div>
      <a className="landing-outline" href="#/news">View all news <Icon name="arrow" size={16}/></a>
    </div>
    {!posts?.length ? <p className="media-highlight-empty">{posts ? error ? 'News is temporarily unavailable. Open the news page to retry.' : 'No published updates yet.' : 'Loading the latest updates…'}</p> : <div className="media-highlight-grid">
      {posts.map(post => <a className="media-highlight-card" href="#/news" key={post.id}>
        <span className="media-category">{label(post.category)}</span><h3>{post.title}</h3><p>{post.summary}</p>
        <small>{day(post.publishedAt)}{post.sourceName ? ` · ${post.sourceName}` : ''}</small>
      </a>)}
    </div>}
  </div></section>;
}

export function PublicNewsPage(props: PublicNewsProps) {
  const { landing, settings } = usePortalContent();
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [posts, setPosts] = useState<Post[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    api<Post[]>(OFFLINE_NEWS_PATH).then(rows => { if (live) setPosts(rows); })
      .catch(e => { if (live) setError(messageOf(e)); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [online]);

  const filtered = useMemo(() => posts.filter(post => (!post.expiresAt || Date.parse(post.expiresAt) > Date.now()) && (category === 'ALL' || post.category === category)
    && (!activeSearch || `${post.title} ${post.summary} ${post.sourceName || ''}`.toLocaleLowerCase().includes(activeSearch.toLocaleLowerCase()))), [posts, category, activeSearch]);
  const visiblePosts = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = visiblePosts.length < filtered.length;

  const jumpToSection = (id: string) => {
    window.location.hash = '#/';
    window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }), 80);
  };
  return <div className="landing public-news-page">
    <MediaHeader {...props}/>
    <main id="landing-main" className="media-news-main">
      <section className="media-news-hero"><div className="landing-wide media-news-hero-inner">
        <span className="landing-kicker">{settings.siteName.toUpperCase()} · MEDIA</span>
        <h1>Education news</h1>
        <p>Keep up with exam updates, admissions, scholarships and education across Nigeria.</p>
      </div></section>
      <section className="landing-section media-news-section"><div className="landing-wide">
        <div className="media-news-toolbar">
          <form className="media-news-search" onSubmit={event => { event.preventDefault(); setPage(1); setActiveSearch(search.trim()); }}>
            <label><span className="sr-only">Search education news</span><Icon name="search" size={17}/><input type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} placeholder="Search headlines, exams or scholarships"/></label>
            <button className="landing-solid" type="submit">Search</button>
            {activeSearch && <button className="landing-outline" type="button" onClick={() => { setSearch(''); setActiveSearch(''); setPage(1); }}>Clear</button>}
          </form>
          <div className="media-news-categories" role="group" aria-label="Filter education news">
            {['ALL', ...NEWS_CATEGORIES].map(item => <button key={item} className={category === item ? 'selected' : ''} aria-pressed={category === item} onClick={() => { setCategory(item); setPage(1); }}>{item === 'ALL' ? 'All news' : label(item)}</button>)}
          </div>
        </div>
        {!online && <p className="media-news-status" role="status">You are offline. Showing education news saved on this device.</p>}
        {error && <p className="media-news-status" role="alert">{error}</p>}
        {loading && posts.length === 0 && !error && <p className="media-news-status" role="status">Loading education news…</p>}
        {!loading && !visiblePosts.length && !error && <div className="media-news-empty"><BrandMark size={38}/><h2>{posts.length ? 'No matching news' : 'No news published yet'}</h2><p>{posts.length ? 'Try another category or search phrase.' : 'New updates will appear here after an editor reviews and publishes them.'}</p></div>}
        {!!visiblePosts.length && <div className="media-news-grid">{visiblePosts.map((post, index) => <article className={'media-news-card' + (index === 0 ? ' media-news-featured' : '')} key={post.id}>
          <div className="media-news-card-top"><span className="media-category">{label(post.category)}</span><time dateTime={post.publishedAt}>{day(post.publishedAt)}</time></div>
          <h2>{post.title}</h2><p>{post.summary}</p>
          <div className="media-news-card-bottom"><span>{post.sourceName || settings.siteName}</span>{post.sourceUrl && <a href={post.sourceUrl} target="_blank" rel="noopener noreferrer">Read original <Icon name="external" size={15}/></a>}</div>
        </article>)}</div>}
        {hasMore && <div className="media-news-more"><button className="landing-outline" onClick={() => setPage(value => value + 1)}>Load more news <Icon name="arrow" size={16}/></button></div>}
      </div></section>
      <section className="media-news-cta"><div className="landing-wide"><div><span className="landing-kicker">LEARN AND PREPARE</span><h2>Turn updates into your next step.</h2><p>Explore exam practice, study resources and support for your learning journey.</p></div><a className="landing-solid" href="#/practice">Explore practice <Icon name="arrow" size={16}/></a></div></section>
    </main>
    <SiteFooter onExam={code => { window.location.hash = '#/'; window.setTimeout(() => props.onExam(code), 80); }} onSection={jumpToSection}/>
  </div>;
}
