import { useState } from 'react';
import { api, API_BASE, downloadFile } from '../api';
import { label, naira, SignInPrompt, Status, Tabs, Title, useAction, useResource, type PageProps } from './shared';

export type BookCard = { id: string; title: string; author: string; description: string; category: string; priceKobo: number; coverVersion: string | null; hasFile: boolean; published: boolean };
type Reading = { id: string; title: string; author: string; content: string | null; hasFile: boolean };

function Reader({ id, auth, onAuth }: PageProps & { id: string }) {
  const book = useResource<Reading>(auth ? '/library/books/' + id + '/read' : null, auth?.token);
  const download = useAction();
  return <div className="content-page directory-page">
    <a className="text-button service-back" href="#/library">← Back to library</a>
    {!auth ? <SignInPrompt onAuth={onAuth}>Sign in to read this book.</SignInPrompt> : <>
      <Status error={book.error || download.error}/>
      {book.data && <article className="panel lc-reader">
        <h1>{book.data.title}</h1><small>{book.data.author}</small>
        {book.data.hasFile && <button className="button secondary" disabled={download.busy} onClick={() => { void download.run(() => downloadFile('/library/books/' + id + '/file', auth.token, 'book.pdf')); }}>{download.busy ? 'Downloading…' : 'Download PDF'}</button>}
        {book.data.content && <div className="lc-book-text">{book.data.content}</div>}
      </article>}
    </>}
  </div>;
}

export function LibraryPage({ auth, onAuth, bookId }: PageProps & { bookId?: string }) {
  const books = useResource<BookCard[]>('/library/books');
  const owned = useResource<BookCard[]>(auth ? '/library/mine' : null, auth?.token);
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const action = useAction();
  if (bookId) return <Reader key={bookId} id={bookId} auth={auth} onAuth={onAuth}/>;
  const ownedIds = new Set(owned.data?.map(b => b.id));
  const term = search.trim().toLowerCase();
  const list = (category === 'MINE' ? owned.data || [] : books.data || [])
    .filter(b => (category === 'ALL' || category === 'MINE' || b.category === category) && (!term || (b.title + ' ' + b.author).toLowerCase().includes(term)));
  async function buy(book: BookCard) {
    if (!auth) { onAuth(); return; }
    if (!window.confirm('Buy “' + book.title + '” for ' + naira(book.priceKobo) + ' from your wallet?')) return;
    const bought = await action.run(() => api('/library/books/' + book.id + '/buy', { token: auth.token, method: 'POST' }), 'Purchase complete. You can read it now.');
    if (bought) await owned.reload();
  }
  return <div className="content-page directory-page">
    <Title eyebrow="LIBRARY" title="Books & novels">Textbooks, study guides and novels you can read in your account.</Title>
    <Tabs value={category} onChange={setCategory} items={[['ALL', 'All'], ['TEXTBOOK', 'Textbooks'], ['STUDY_GUIDE', 'Study guides'], ['NOVEL', 'Novels'], ['OTHER', 'Other'], ['MINE', 'My books']]}/>
    <form className="lc-search" onSubmit={e => e.preventDefault()}><input placeholder="Search title or author" aria-label="Search books" value={search} onChange={e => setSearch(e.target.value)}/></form>
    <Status message={action.message} error={books.error || action.error}/>
    <div className="lc-grid">
      {list.map(book => {
        const canRead = book.priceKobo === 0 || ownedIds.has(book.id);
        return <article className="panel lc-card" key={book.id}>
          {book.coverVersion && <img className="lc-cover" src={API_BASE + '/library/books/' + book.id + '/cover?v=' + book.coverVersion} alt="" loading="lazy"/>}
          <h2>{book.title}</h2><small>{book.author} · {label(book.category)}</small><p>{book.description}</p>
          <strong>{ownedIds.has(book.id) ? 'Purchased' : book.priceKobo ? naira(book.priceKobo) : 'Free'}</strong>
          {canRead ? <a className="button primary" href={'#/library/' + book.id} onClick={e => { if (!auth) { e.preventDefault(); onAuth(); } }}>Read</a> :
            <button className="button primary" disabled={action.busy} onClick={() => { void buy(book); }}>Buy</button>}
        </article>;
      })}
      {books.data && !list.length && <div className="panel lc-empty"><p>No books here yet.</p></div>}
    </div>
  </div>;
}
