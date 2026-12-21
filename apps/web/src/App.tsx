import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, messageOf, readAuth, writeAuth } from './api';
import { BankPage, Dashboard, navigate, PracticePage, ResultsPage } from './pages';
import { ResultPage, SessionPage } from './session';
import { listSessions, metaGet, metaPut, queueCount, requestSubmit, syncQueue } from './storage';
import type { AuthState, ExamBody, HistoryItem, SavedSession } from './types';
import type { PracticePreset } from './study-areas';
import { AuthDialog } from './ui';
import { BrandMark, Icon } from './visuals';
import Landing from './landing';
import { ResultServicesPage } from './ResultServices';
import { AdminWorkspace } from './AdminWorkspace';

const links = [
  { route: 'overview', label: 'Overview', icon: 'grid' },
  { route: 'practice', label: 'Practice', icon: 'clipboard' },
  { route: 'bank', label: 'Question bank', icon: 'book' },
  { route: 'results', label: 'My results', icon: 'chart' },
  { route: 'services', label: 'Result services', icon: 'search' }
];
function routeFromHash() {
  if (!window.location.hash && /^\/board\/?$/.test(window.location.pathname)) return 'board';
  const route = window.location.hash.replace(/^#\/?/, '');
  return !route || ['admin', 'board', 'exam-boards', 'study-areas', 'popular-subjects', 'how-it-works', 'offline-study'].includes(route) ? 'landing' : route;
}
function localHistory(s: SavedSession): HistoryItem {
  return { id: s.session.sessionId, mode: s.session.mode, status: s.result ? 'SUBMITTED' : 'IN_PROGRESS',
    startedAt: s.session.startedAt, submittedAt: s.result?.submittedAt || null, score: s.result?.totalScore ?? null,
    totalQuestions: s.session.subjects.reduce((n, sub) => n + sub.questions.length, 0), examBody: { code: s.session.exam } };
}
export default function App() {
  const [auth, setAuth] = useState<AuthState | null>(readAuth);
  const [route, setRoute] = useState(routeFromHash);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authDestination, setAuthDestination] = useState<'overview' | 'practice' | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [catalog, setCatalog] = useState<ExamBody[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [selectedExam, setSelectedExam] = useState('JAMB');
  const [practicePreset, setPracticePreset] = useState<PracticePreset | null>(null);
  const [serverHistory, setServerHistory] = useState<HistoryItem[]>([]);
  const [locals, setLocals] = useState<SavedSession[]>([]);
  const [queued, setQueued] = useState(0);
  const [syncIssue, setSyncIssue] = useState('');
  const [storageIssue, setStorageIssue] = useState('');
  useEffect(() => {
    const hash = () => { setRoute(routeFromHash()); setMenuOpen(false); setAccountOpen(false); window.scrollTo(0, 0); };
    const network = () => setOnline(navigator.onLine);
    window.addEventListener('hashchange', hash); window.addEventListener('online', network); window.addEventListener('offline', network);
    return () => { window.removeEventListener('hashchange', hash); window.removeEventListener('online', network); window.removeEventListener('offline', network); };
  }, []);
  const loadCatalog = useCallback(async () => {
    try {
      const data = await api<ExamBody[]>('/exam-bodies');
      if (!Array.isArray(data)) throw new Error('The exam catalogue response was unexpected.');
      setCatalog(data); setCatalogError(''); await metaPut('catalog', data).catch(() => {});
    } catch (e) { setCatalogError(messageOf(e)); }
  }, []);
  useEffect(() => {
    void metaGet<ExamBody[]>('catalog').then(data => { if (data) setCatalog(old => old.length ? old : data); }).catch(() => {});
    if (online) void loadCatalog();
  }, [online, loadCatalog]);
  useEffect(() => {
    setServerHistory([]); setLocals([]); setQueued(0); setSyncIssue(''); setStorageIssue('');
    if (!auth) return;
    let live = true;
    const userId = auth.user.id;
    async function refresh() {
      try {
        const [sessions, count] = await Promise.all([listSessions(userId), queueCount(userId)]);
        if (live) { setLocals(sessions); setQueued(count); setStorageIssue(''); }
      } catch (e) { if (live) setStorageIssue('Local storage is unavailable. ' + messageOf(e)); }
    }
    async function sync() {
      try {
        for (const saved of await listSessions(userId)) {
          if (!saved.result && !saved.pendingSubmit && Date.now() >= Date.parse(saved.session.deadline)) await requestSubmit(userId, saved.session.sessionId);
        }
        const issue = await syncQueue(auth!);
        if (live) setSyncIssue(issue || '');
        await refresh();
      } catch (e) { if (live) setStorageIssue(messageOf(e)); }
    }
    void metaGet<HistoryItem[]>(userId + ':history').then(h => { if (live && h) setServerHistory(h); }).catch(() => {});
    if (online) api<HistoryItem[]>('/sessions', { token: auth.token }).then(async h => {
      if (live) setServerHistory(h);
      await metaPut(userId + ':history', h).catch(() => {});
    }).catch(() => {});
    void refresh(); void sync();
    const onChange = () => { void refresh(); };
    window.addEventListener('kindness-storage', onChange);
    const interval = window.setInterval(() => { void sync(); }, 12000);
    return () => { live = false; clearInterval(interval); window.removeEventListener('kindness-storage', onChange); };
  }, [auth, online]);
  const history = useMemo(() => {
    const merged = new Map(serverHistory.map(h => [h.id, h]));
    for (const s of locals) {
      const old = merged.get(s.session.sessionId);
      if (old?.status === 'SUBMITTED' && !s.result) continue;
      merged.set(s.session.sessionId, localHistory(s));
    }
    return [...merged.values()].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  }, [serverHistory, locals]);
  function signedIn(next: AuthState) {
    writeAuth(next); setAuth(next); setAuthOpen(false);
    if (authDestination) navigate(authDestination);
    setAuthDestination(null);
  }
  function signOut() { writeAuth(null); setAuth(null); setAccountOpen(false); navigate(''); }
  function selectExam(code: string, preset: PracticePreset | null = null) {
    setSelectedExam(code); setPracticePreset(preset); navigate('practice');
  }
  function changeExam(code: string) { setSelectedExam(code); setPracticePreset(null); }
  const section = route.split('/')[0];
  const active = section === 'session' ? 'practice' : section === 'result' ? 'results' : section;
  const title = section === 'session' ? 'Session workspace' : section === 'result' ? 'Session result' : links.find(l => l.route === section)?.label || 'Overview';
  const openAuthMode = (mode: 'login' | 'register', destination: 'overview' | 'practice' | null) => {
    setAuthMode(mode); setAuthDestination(destination); setAuthOpen(true);
  };
  const openAuth = () => openAuthMode('login', null);
  if (section === 'landing') return <>
    <Landing signedIn={!!auth} onStart={() => openAuthMode('register', 'practice')} onSignIn={() => openAuthMode('login', 'overview')}
      onWorkspace={() => navigate('overview')} onExam={selectExam} onPractice={selectExam}/>
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </>;
  if (section === 'board') return <div className="board-shell">
    <header className="board-header"><a className="board-brand" href="/"><BrandMark size={38}/><span>Kindness CBT <small>Board workspace</small></span></a>
      {auth ? <button className="button secondary" onClick={signOut}>Sign out</button> : <button className="button primary" onClick={openAuth}>Sign in</button>}
    </header>
    <main className="board-content"><AdminWorkspace auth={auth} onAuth={openAuth}/></main>
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </div>;
  let content;
  if (section === 'practice') content = <PracticePage catalog={catalog} selectedExam={selectedExam} setSelectedExam={changeExam} preset={practicePreset} auth={auth} onAuth={openAuth}/>;
  else if (section === 'bank') content = <BankPage catalog={catalog} auth={auth} onAuth={openAuth}/>;
  else if (section === 'results') content = <ResultsPage history={history} auth={auth} onAuth={openAuth}/>;
  else if (section === 'services') content = <ResultServicesPage parts={route.split('/')}/>;
  else if (section === 'session' && route.split('/')[1]) content = <SessionPage key={route} id={route.split('/')[1]} auth={auth} onAuth={openAuth}/>;
  else if (section === 'result' && route.split('/')[1]) content = <ResultPage key={route} id={route.split('/')[1]} auth={auth} onAuth={openAuth}/>;
  else content = <Dashboard history={history} queued={queued} auth={auth} onExam={selectExam} onAuth={openAuth}/>;
  return <div className="app-shell">
    {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)}/>}
    <aside className={'sidebar ' + (menuOpen ? 'open' : '')}>
      <button className="brand" onClick={() => navigate('')} aria-label="Kindness CBT home"><BrandMark size={44}/><span><strong>Kindness</strong><small>CBT STUDENT</small></span></button>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Workspace navigation">{links.map(l => <button key={l.route} className={active === l.route ? 'active' : ''} onClick={() => { navigate(l.route); setMenuOpen(false); }} aria-current={active === l.route ? 'page' : undefined}>
        <Icon name={l.icon} size={21}/><span>{l.label}</span>{active === l.route && <i/>}
      </button>)}</nav>
      <div className="sidebar-bottom"><div className="offline-card"><span className="offline-icon"><Icon name="cloud" size={22}/></span>
        <strong>Study anywhere</strong><p>Saved answers sync when your connection returns.</p>
        <span className="offline-caption"><i/> Offline queue enabled</span></div>
        <div className="sidebar-foot"><BrandMark size={23}/><span>Kindness CBT</span><span>v1.0</span></div>
      </div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="top-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Icon name="menu"/></button>
        <span className="breadcrumb-root">Student workspace</span><Icon name="chevron" size={15}/><strong>{title}</strong></div>
        <div className="top-actions"><span className={'connection ' + (online ? '' : 'is-offline')}><Icon name={online ? 'wifi' : 'offline'} size={16}/>{online ? 'Online' : 'Offline'}</span>
          {auth ? <div className="account-wrap"><button className="account-button" onClick={() => setAccountOpen(!accountOpen)} aria-expanded={accountOpen}><span className="avatar">{auth.user.name.charAt(0).toUpperCase()}</span><span className="account-name">{auth.user.name}</span><Icon name="down" size={15}/></button>
            {accountOpen && <div className="account-menu"><strong>{auth.user.name}</strong><small>{auth.user.email || auth.user.phone}</small><button onClick={signOut}><Icon name="logout" size={17}/> Sign out</button></div>}</div> :
            <button className="button top-signin" onClick={openAuth}><Icon name="user" size={17}/> Sign in</button>}
        </div>
      </header>
      <main className="main-content">
        {section === 'overview' && <div className="overview-heading"><div><span className="eyebrow">STUDENT DASHBOARD</span><h1>Study dashboard</h1></div><div className="date-label"><Icon name="calendar" size={17}/>{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div></div>}
        {!online && <div className="banner"><Icon name="offline" size={18}/> You are offline. Saved sessions remain available and answers will sync later.</div>}
        {storageIssue && <p className="error" role="alert">{storageIssue}</p>}
        {syncIssue && <div className="banner" role="status"><Icon name="cloud" size={18}/><span>{syncIssue}</span>{syncIssue.includes('sign-in') && <button className="text-button" onClick={openAuth}>Sign in</button>}</div>}
        {catalogError && !catalog.length && online && (section === 'practice' || section === 'overview') && <div className="banner"><span>Could not load exam subjects from the API.</span><button className="text-button" onClick={() => { void loadCatalog(); }}>Retry</button></div>}
        {content}
      </main>
    </div>
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </div>;
}
