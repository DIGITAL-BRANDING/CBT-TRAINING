import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, hasOfflineLogin, messageOf, readAuth, SIGNED_OUT_EVENT, writeAuth } from './api';
import { clearPersonalResponses } from './offline-cache';
import { BankPage, Dashboard, navigate, PracticePage, ResultsPage, ScienceClassPage } from './pages';
import { ResultPage, SessionPage } from './session';
import { finishLocalPractice, listSessions, metaGet, metaPut, queueCount, requestSubmit, syncQueue } from './storage';
import type { AuthState, ExamBody, HistoryItem, SavedSession } from './types';
import type { PracticePreset } from './study-areas';
import { AuthDialog } from './ui';
import { BrandMark, Icon } from './visuals';
import Landing from './landing';
import { ResultServicesPage } from './ResultServices';
import { AdminWorkspace } from './ControlPanel';
import { usePortalContent } from './PortalProvider';
import { ExamPinsPage, ServiceOrdersPage, VtuPage } from './ServiceDirectory';
import { IdentityServicesPage } from './IdentityServices';
import { WalletPage } from './Wallet';
import { AgentDashboard, FamilyDashboard, TeacherDashboard } from './RoleDashboards';
import { TeacherAssessmentPage } from './TeacherAssessmentPage';
import { ThemeSwitcher } from './ThemeSwitcher';
import { HelpPage } from './learning/HelpPage';
import { TeachersPage } from './learning/TeachersPage';
import { LibraryPage } from './learning/LibraryPage';
import { PublicNewsPage } from './learning/PublicNews';
import { DownloadsPage } from './DownloadsPage';
import { NotificationCenter } from './NotificationCenter';
import { setPushInviteSeen } from './push';
import './workspace-navigation.css';
import './wallet.css';

const links = [
  { route: 'overview', label: 'Dashboard', icon: 'grid' },
  { route: 'teacher-dashboard', label: 'Teacher dashboard', icon: 'user' },
  { route: 'teacher-assessment', label: 'Teaching assessment', icon: 'clipboard' },
  { route: 'agent-dashboard', label: 'Agent dashboard', icon: 'briefcase' },
  { route: 'family-dashboard', label: 'Family dashboard', icon: 'users' },
  { route: 'practice', label: 'CBT Practice', icon: 'clipboard' },
  { route: 'bank', label: 'Question bank', icon: 'book' },
  { route: 'science-class', label: 'Science class', icon: 'flask' },
  { route: 'results', label: 'My results', icon: 'chart' },
  { route: 'services', label: 'All services', icon: 'grid' },
  { route: 'help', label: 'Student help desk', icon: 'help' },
  { route: 'teachers', label: 'Teachers', icon: 'user' },
  { route: 'library', label: 'Books & novels', icon: 'book' },
  { route: 'news', label: 'Education news', icon: 'flag' },
  { route: 'pins', label: 'Buy exam PINs', icon: 'clipboard' },
  { route: 'services/check', label: 'Result checking', icon: 'search' },
  { route: 'services/jamb', label: 'JAMB services', icon: 'briefcase' },
  { route: 'identity/nin', label: 'NIN verification', icon: 'user' },
  { route: 'identity/bvn', label: 'BVN verification', icon: 'user' },
  { route: 'vtu', label: 'VTU services', icon: 'layers' },
  { route: 'wallet', label: 'Wallet', icon: 'briefcase' },
  { route: 'orders', label: 'My service orders', icon: 'clipboard' },
];
const navigationGroups = [
  { label: 'Overview', routes: ['overview'] },
  { label: 'Study', routes: ['practice', 'bank', 'science-class', 'results'] },
  { label: 'Learning support', routes: ['teachers', 'help', 'library', 'news'] },
  { label: 'Services', routes: ['pins', 'services/check', 'services/jamb', 'identity/nin', 'identity/bvn', 'vtu', 'services'] },
  { label: 'Wallet & orders', routes: ['wallet', 'orders'] },
];
function dashboardForRole(role?: string) {
  if (role === 'TEACHER') return 'teacher-dashboard';
  if (role === 'AGENT') return 'agent-dashboard';
  if (role === 'GUARDIAN') return 'family-dashboard';
  return 'overview';
}
function navigationForRole(role?: string) {
  if (role === 'TEACHER') return [
    { label: 'Overview', routes: ['teacher-dashboard'] },
    { label: 'Teaching', routes: ['teachers', 'teacher-assessment'] },
    { label: 'Personal study', routes: ['practice', 'bank', 'results'] },
    { label: 'Services', routes: ['pins', 'services/check', 'services/jamb', 'identity/nin', 'identity/bvn', 'vtu'] },
    { label: 'Wallet & orders', routes: ['wallet', 'orders'] },
  ];
  if (role === 'AGENT') return [
    { label: 'Overview', routes: ['agent-dashboard'] },
    { label: 'Sell services', routes: ['pins', 'services/check', 'services/jamb', 'identity/nin', 'identity/bvn', 'vtu', 'services'] },
    { label: 'Money & orders', routes: ['wallet', 'orders'] },
  ];
  if (role === 'GUARDIAN') return [
    { label: 'Overview', routes: ['family-dashboard'] },
    { label: 'Support learning', routes: ['teachers', 'help', 'library', 'news'] },
    { label: 'Exam services', routes: ['pins', 'services/check', 'services/jamb', 'identity/nin', 'identity/bvn', 'services'] },
    { label: 'Wallet & orders', routes: ['wallet', 'orders'] },
  ];
  return navigationGroups;
}
function roleLabel(role?: string) {
  if (role === 'TEACHER') return 'TEACHER';
  if (role === 'AGENT') return 'BUSINESS';
  if (role === 'GUARDIAN') return 'PARENT / GUARDIAN';
  return 'STUDENT';
}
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
  const { settings, services } = usePortalContent();
  const [auth, setAuth] = useState<AuthState | null>(readAuth);
  const [route, setRoute] = useState(routeFromHash);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authDestination, setAuthDestination] = useState<string | null>(null);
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
    const signedOut = () => setAuth(null);
    window.addEventListener('hashchange', hash); window.addEventListener('online', network); window.addEventListener('offline', network);
    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    return () => { window.removeEventListener('hashchange', hash); window.removeEventListener('online', network); window.removeEventListener('offline', network); window.removeEventListener(SIGNED_OUT_EVENT, signedOut); };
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
    if (online) {
      void loadCatalog();
      // Keep the latest published news in the device cache for reading without a connection.
      void api('/news?page=1&limit=100').catch(() => {});
    }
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
          if (!saved.result && !saved.pendingSubmit && Date.now() >= Date.parse(saved.session.deadline)) {
            if (!(await finishLocalPractice(userId, saved.session.sessionId))) await requestSubmit(userId, saved.session.sessionId);
          }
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
    setPushInviteSeen(next.user.id, false);
    writeAuth(next); setAuth(next); setAuthOpen(false);
    if (authDestination) navigate(authDestination);
    else if (route === 'landing' || route === 'board') navigate(dashboardForRole(next.user.role));
    setAuthDestination(null);
  }
  function signOut() {
    if (auth) void api('/auth/logout', { token: auth.token, method: 'POST', body: { refreshToken: auth.refreshToken } }).catch(() => {});
    // Without offline sign-in there is no way back to this data offline, so do not leave it on the device.
    if (!hasOfflineLogin()) void clearPersonalResponses();
    writeAuth(null); setAuth(null); setAccountOpen(false); navigate('');
  }
  function selectExam(code: string, preset: PracticePreset | null = null) {
    setSelectedExam(code); setPracticePreset(preset); navigate('practice');
  }
  function changeExam(code: string) { setSelectedExam(code); setPracticePreset(null); }
  const section = route.split('/')[0];
  const cbtRoute = section === 'practice' || (['session', 'result'].includes(section) && !!route.split('/')[1]);
  useEffect(() => {
    if (!auth) return;
    const roleHomeRoutes = ['overview', 'teacher-dashboard', 'agent-dashboard', 'family-dashboard'];
    if (roleHomeRoutes.includes(section) && section !== dashboardForRole(auth.user.role)) navigate(dashboardForRole(auth.user.role));
  }, [auth, section]);
  const active = section === 'session' ? 'practice' : section === 'result' ? 'results' :
    section === 'identity' ? route.split('/').slice(0, 2).join('/') :
    section === 'services' && route.split('/')[1] === 'token' ? 'pins' :
    section === 'services' && ['check', 'jamb'].includes(route.split('/')[1]) ? route.split('/').slice(0, 2).join('/') : section;
  const title = section === 'session' ? 'Session workspace' : section === 'result' ? 'Session result' : links.find(l => l.route === active)?.label || 'Dashboard';
  const openAuthMode = (mode: 'login' | 'register', destination: string | null) => {
    setAuthMode(mode); setAuthDestination(destination); setAuthOpen(true);
  };
  const openAuth = () => openAuthMode('login', null);
  if (section === 'landing') return <>
    <Landing signedIn={!!auth} onStart={() => openAuthMode('register', null)} onSignIn={() => openAuthMode('login', null)}
      onWorkspace={() => navigate('overview')} onExam={selectExam} onPractice={selectExam}/>
    {auth && <NotificationCenter auth={auth}/>}
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </>;
  if (section === 'news') return <>
    <PublicNewsPage signedIn={!!auth} onStart={() => openAuthMode('register', null)} onSignIn={openAuth}
      onWorkspace={() => navigate(dashboardForRole(auth?.user.role))} onExam={selectExam}/>
    {auth && <NotificationCenter auth={auth}/>}
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </>;
  if (section === 'downloads') return <DownloadsPage signedIn={!!auth} onStart={() => openAuthMode('register', null)} onSignIn={openAuth}
    onWorkspace={() => navigate(dashboardForRole(auth?.user.role))} onExam={selectExam}/>;
  if (section === 'board') return <div className="board-shell">
    <header className="board-header"><a className="board-brand" href="/"><BrandMark size={38}/><span>{settings.siteName} <small>Board workspace</small></span></a>
      <div className="board-header-actions"><ThemeSwitcher compact/>{auth ? <button className="button secondary" onClick={signOut}>Sign out</button> : <button className="button primary" onClick={openAuth}>Sign in</button>}</div>
    </header>
    <main className="board-content"><AdminWorkspace auth={auth} onAuth={openAuth} catalog={catalog}/></main>
    {auth && <NotificationCenter auth={auth}/>}
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </div>;
  if (cbtRoute) return <div className="cbt-workspace">
    <header className="cbt-workspace-header"><button className="cbt-exit" onClick={() => navigate(dashboardForRole(auth?.user.role))}><Icon name="chevron" size={18}/> <span>Exit CBT</span></button>
      <a className="cbt-workspace-brand" href="#/practice" aria-label="CBT Practice"><BrandMark size={34}/><span><strong>{settings.siteName}</strong><small>CBT Practice</small></span></a>
      <div className="cbt-workspace-actions"><span className={'cbt-online ' + (online && !auth?.offline ? '' : 'offline')}><Icon name={online && !auth?.offline ? 'wifi' : 'offline'} size={15}/>{auth?.offline ? 'Offline sign-in' : online ? 'Online' : 'Offline'}</span><ThemeSwitcher compact/>
        {auth && <span className="cbt-candidate">{auth.user.name}</span>}</div>
    </header>
    <main className="cbt-workspace-main">
      {section === 'practice' ? <PracticePage catalog={catalog} selectedExam={selectedExam} setSelectedExam={changeExam} preset={practicePreset} auth={auth} onAuth={openAuth}/> :
        section === 'session' && route.split('/')[1] ? <SessionPage key={route} id={route.split('/')[1]} auth={auth} onAuth={openAuth}/> :
          <ResultPage key={route} id={route.split('/')[1]} auth={auth} onAuth={openAuth}/>}
    </main>
    {auth && <NotificationCenter auth={auth}/>}
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </div>;
  let content;
  if (section === 'bank') content = <BankPage catalog={catalog} auth={auth} onAuth={openAuth}/>;
  else if (section === 'science-class') content = <ScienceClassPage/>;
  else if (section === 'results') content = <ResultsPage history={history} auth={auth} onAuth={openAuth}/>;
  else if (section === 'services') content = <ResultServicesPage parts={route.split('/')} auth={auth} onAuth={openAuth}/>;
  else if (section === 'help') content = <HelpPage auth={auth} onAuth={openAuth}/>;
  else if (section === 'teachers') content = <TeachersPage auth={auth} onAuth={openAuth}/>;
  else if (section === 'library') content = <LibraryPage auth={auth} onAuth={openAuth} bookId={route.split('/')[1]}/>;
  else if (section === 'pins') content = <ExamPinsPage auth={auth} onAuth={openAuth}/>;
  else if (section === 'vtu') content = <VtuPage category={route.split('/')[1]} auth={auth} onAuth={openAuth}/>;
  else if (section === 'identity') content = <IdentityServicesPage key={route} type={route.split('/')[1] as 'nin' | 'bvn' | undefined} auth={auth} onAuth={openAuth}/>;
  else if (section === 'orders') content = <ServiceOrdersPage auth={auth} onAuth={openAuth}/>;
  else if (section === 'teacher-dashboard') content = <TeacherDashboard auth={auth} onAuth={openAuth}/>;
  else if (section === 'teacher-assessment') content = <TeacherAssessmentPage auth={auth} onAuth={openAuth}/>;
  else if (section === 'agent-dashboard') content = <AgentDashboard auth={auth} onAuth={openAuth}/>;
  else if (section === 'family-dashboard') content = <FamilyDashboard auth={auth} onAuth={openAuth}/>;
  else if (section === 'wallet') content = <WalletPage auth={auth} onAuth={openAuth} onSignedOut={signOut} onProfileSaved={user => {
    if (!auth) return;
    const updated = { ...auth, user }; writeAuth(updated); setAuth(updated);
  }}/>;
  else content = <Dashboard history={history} queued={queued} auth={auth} onExam={selectExam} onAuth={openAuth}/>;
  return <div className="app-shell">
    {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)}/>}
    <aside className={'sidebar ' + (menuOpen ? 'open' : '')}>
      <button className="brand" onClick={() => navigate(dashboardForRole(auth?.user.role))} aria-label={settings.siteName + ' home'}><BrandMark size={44}/><span><strong>{settings.siteName}</strong><small>{roleLabel(auth?.user.role)}</small></span></button>
      <nav className="workspace-nav" aria-label="Workspace navigation">{navigationForRole(auth?.user.role).map(group => {
        const items = group.routes.filter(path => (path !== 'pins' || services.showTokens) && (path !== 'services/check' || services.showChecking) &&
          (path !== 'services/jamb' || services.showJamb) && (path !== 'vtu' || services.showVtu));
        return items.length > 0 && <div key={group.label}><div className="sidebar-label">{group.label}</div>
          <div className="side-nav">{items.map(path => { const l = links.find(link => link.route === path)!; return <button key={path} className={active === path ? 'active' : ''}
            onClick={() => { navigate(path); setMenuOpen(false); }} aria-current={active === path ? 'page' : undefined}>
            <Icon name={l.icon} size={20}/><span>{l.label}</span>{active === path && <i/>}
          </button>; })}</div></div>;
      })}</nav>
      <div className="sidebar-bottom"><div className="sidebar-account"><span className="sidebar-avatar">{auth?.user.name.charAt(0).toUpperCase() || <Icon name="user" size={19}/>}</span>
        <span><strong>{auth?.user.name || 'Student account'}</strong><small>{auth?.user.email || auth?.user.phone || 'Not signed in'}</small></span></div>
        <button className="sidebar-account-action" onClick={auth ? signOut : openAuth}><Icon name={auth ? 'logout' : 'user'} size={17}/>{auth ? 'Sign out' : 'Sign in'}</button>
      </div>
    </aside>
    <div className="main-area">
      <header className="topbar"><div className="top-left"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Icon name="menu"/></button>
        <span className="breadcrumb-root">Your workspace</span><Icon name="chevron" size={15}/><strong>{title}</strong></div>
        <div className="top-actions"><span className={'connection ' + (online && !auth?.offline ? '' : 'is-offline')}><Icon name={online && !auth?.offline ? 'wifi' : 'offline'} size={16}/>{auth?.offline ? 'Offline sign-in' : online ? 'Online' : 'Offline'}</span><ThemeSwitcher compact/>
          {auth ? <div className="account-wrap"><button className="account-button" onClick={() => setAccountOpen(!accountOpen)} aria-expanded={accountOpen}><span className="avatar">{auth.user.name.charAt(0).toUpperCase()}</span><span className="account-name">{auth.user.name}</span><Icon name="down" size={15}/></button>
            {accountOpen && <div className="account-menu"><strong>{auth.user.name}</strong><small>{auth.user.email || auth.user.phone}</small><button onClick={signOut}><Icon name="logout" size={17}/> Sign out</button></div>}</div> :
            <button className="button top-signin" onClick={openAuth}><Icon name="user" size={17}/> Sign in</button>}
        </div>
      </header>
      <main className="main-content">
        {section === 'overview' && <div className="overview-heading"><div><span className="eyebrow">STUDENT DASHBOARD</span><h1>Study dashboard</h1></div><div className="date-label"><Icon name="calendar" size={17}/>{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</div></div>}
        {auth?.offline ? <div className="banner"><Icon name="offline" size={18}/><span>{online ? 'You are using offline sign-in. Saved study remains available; reconnect and sign in online to sync answers or use wallet and services.' : 'You are signed in offline. Saved study remains available; answers will sync after you reconnect and sign in online.'}</span>{online && <button className="text-button" onClick={openAuth}>Sign in online</button>}</div> : !online && <div className="banner"><Icon name="offline" size={18}/> You are offline. Saved sessions remain available and answers will sync later.</div>}
        {storageIssue && <p className="error" role="alert">{storageIssue}</p>}
        {syncIssue && <div className="banner" role="status"><Icon name="cloud" size={18}/><span>{syncIssue}</span>{syncIssue.includes('sign-in') && <button className="text-button" onClick={openAuth}>Sign in</button>}</div>}
        {catalogError && !catalog.length && online && (section === 'practice' || section === 'overview') && <div className="banner"><span>Could not load exam subjects from the API.</span><button className="text-button" onClick={() => { void loadCatalog(); }}>Retry</button></div>}
        {content}
      </main>
    </div>
    {auth && <NotificationCenter auth={auth} promptOnDashboard={section === dashboardForRole(auth.user.role)}/>}
    {authOpen && <AuthDialog initialMode={authMode} onClose={() => setAuthOpen(false)} onSuccess={signedIn}/>}
  </div>;
}
