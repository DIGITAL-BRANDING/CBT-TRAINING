import { useEffect, useState } from 'react';
import { api, ApiError, messageOf } from './api';
import { metaGet, metaPut, saveSession } from './storage';
import { cacheQuestionImages } from './media';
import type { AuthState, ExamBody, Feedback, HistoryItem, Mode, Option, Session, SessionSubject } from './types';
import { readFeedbackLanguage, saveFeedbackLanguage } from './feedback-language';
import type { FeedbackLanguage } from './feedback-language';
import { Icon } from './visuals';
import { StudyAreaPicker } from './StudyAreaPicker';
import { hasStudyAreas, isGeneral, readStudyArea, rememberStudyArea, subjectsForArea, type PracticePreset, type StudyArea } from './study-areas';
import { ServicesPanel } from './ResultServices';
import { usePortalContent } from './PortalProvider';
import { portalExams, type PortalExam } from './portal-content';

export const navigate = (route: string) => { window.location.hash = '/' + route; };
const fallbackQuestionYears = Array.from({ length: new Date().getFullYear() - 1977 }, (_, index) => new Date().getFullYear() - index);
type PreparedOfflinePractice = { id: string; settingsKey: string; request: { exam: string; subjects: string[]; year?: number }; pack: { exam: string; mode: 'PRACTICE'; durationSec: number; subjects: SessionSubject[] }; savedAt: string };
const offlinePracticesKey = (userId: string) => 'offline-practices:' + userId;
export const examDetails: Record<string, { title: string; subtitle: string; tone: string; icon: string }> = {
  JAMB: { title: 'JAMB', subtitle: 'University entrance', tone: 'violet', icon: 'target' },
  WAEC: { title: 'WAEC', subtitle: 'Senior school certificate', tone: 'mint', icon: 'book' },
  NECO: { title: 'NECO', subtitle: 'National examinations', tone: 'peach', icon: 'layers' }
};
export function detail(code: string) {
  return examDetails[code] || { title: code, subtitle: 'Exam practice', tone: 'violet', icon: 'clipboard' };
}
export function ExamCard({ code, onClick, selected = false }: { code: string; onClick: () => void; selected?: boolean }) {
  const { exams } = usePortalContent();
  const d = detail(code);
  return <button className={'exam-card ' + (selected ? 'selected' : '')} onClick={onClick} aria-pressed={selected}>
    <span className={'tile-icon ' + d.tone}><Icon name={d.icon} size={25}/></span>
    <span className="exam-card-text"><strong>{d.title}</strong><small>{portalExams.includes(code as PortalExam) ? exams[code as PortalExam] : d.subtitle}</small></span>
    <Icon name={selected ? 'check' : 'chevron'} className="card-arrow" size={19}/>
  </button>;
}
export function SectionHeading({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return <div className="section-heading"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{action}</div>;
}
export function Empty({ icon = 'clipboard', title, text, action }: { icon?: string; title: string; text: string; action?: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Icon name={icon} size={23}/></span><div><strong>{title}</strong><p>{text}</p>{action}</div></div>;
}
export function HistoryList({ items }: { items: HistoryItem[] }) {
  return <div className="history-list">{items.map(item => <button className="history-row" key={item.id} onClick={() => navigate((item.status === 'SUBMITTED' ? 'result/' : 'session/') + item.id)}>
    <span className={'tile-icon ' + detail(item.examBody.code).tone}><Icon name={item.status === 'SUBMITTED' ? 'award' : 'clipboard'}/></span>
    <span className="history-info"><strong>{item.examBody.code} {item.mode === 'PRACTICE' ? 'practice' : 'exam'}</strong><small>{new Date(item.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · {item.totalQuestions} questions</small></span>
    <span className={'status-pill ' + (item.status === 'SUBMITTED' ? 'done' : 'progress')}>{item.status === 'SUBMITTED' ? 'Completed' : 'In progress'}</span>
    <Icon name="chevron" size={18}/>
  </button>)}</div>;
}
const jambObjectivePdfs = [
  { subject: 'Biology', group: 'Science', file: 'JAMB-Biology-2015-Objective-StudentFirst.pdf' },
  { subject: 'Chemistry', group: 'Science', file: 'JAMB-Chemistry-2015-Objective-StudentFirst.pdf' },
  { subject: 'Mathematics', group: 'Science', file: 'JAMB-Mathematics-2015-Objective-StudentFirst.pdf' },
  { subject: 'Physics', group: 'Science', file: 'JAMB-Physics-2015-Objective-StudentFirst.pdf' },
  { subject: 'English Language', group: 'Arts', file: 'JAMB-English-Language-2015-Objective-StudentFirst.pdf' },
  { subject: 'Literature in English', group: 'Arts', file: 'JAMB-Literature-In-English-2015-Objective-StudentFirst.pdf' },
  { subject: 'Government', group: 'Arts', file: 'JAMB-Government-2015-Objective-StudentFirst.pdf' },
  { subject: 'Christian Religious Studies', group: 'Arts', file: 'JAMB-Christian-Religious-Studies-2015-Objective-StudentFirst.pdf' },
  { subject: 'Islamic Religious Studies', group: 'Arts', file: 'JAMB-Islamic-Religious-Studies-2015-Objective-StudentFirst.pdf' },
  { subject: 'Commerce', group: 'Commercial', file: 'JAMB-Commerce-2015-Objective-StudentFirst.pdf' },
  { subject: 'Economics', group: 'Commercial', file: 'JAMB-Economics-2015-Objective-StudentFirst.pdf' },
  { subject: 'Financial Accounting', group: 'Commercial', file: 'JAMB-Financial-Accounting-2015-Objective-StudentFirst.pdf' },
] as const;
const scienceObjectivePdfs = jambObjectivePdfs.filter(item => item.group === 'Science');

export function ScienceClassPage() {
  const [active, setActive] = useState<typeof scienceObjectivePdfs[number] | null>(null);
  const [saving, setSaving] = useState('');
  // The service worker keeps every pack it serves, so fetching each one is enough to save it.
  async function saveAll() {
    if (!navigator.serviceWorker?.controller) { setSaving('Offline saving is not ready yet. Reload the page and try again.'); return; }
    try {
      for (const [index, item] of scienceObjectivePdfs.entries()) {
        setSaving(`Saving ${index + 1} of ${scienceObjectivePdfs.length}…`);
        const response = await fetch('/docs/' + item.file);
        if (!response.ok) throw new Error();
        await response.blob();
      }
      setSaving('Saved. These packs now open without internet.');
    } catch { setSaving('Could not save every pack. Check your connection and try again.'); }
  }
  return <div className="content-page directory-page science-class-page">
    <div className="page-title"><span className="eyebrow">SCIENCE CLASS</span><h1>Science Class</h1><p>Read Biology, Chemistry, Mathematics and Physics objective packs inside the browser.</p></div>
    <section className="panel science-class-note"><Icon name="flask" size={22}/><div><strong>Study in one place</strong><p>Choose a subject below. The pack opens in the in-browser reader; there is no download button on this page.</p>
      <p>A pack you open is kept for offline reading. <button type="button" className="text-button" onClick={() => { void saveAll(); }}>Save all 4 for offline (about 5 MB)</button></p>
      {saving && <p role="status">{saving}</p>}</div></section>
    <div className="resource-grid science-resource-grid">{scienceObjectivePdfs.map(item => <article className="resource-card" key={item.file}>
      <span className="resource-icon science"><Icon name="flask" size={20}/></span>
      <div className="resource-card-copy"><span className="resource-group">Science · JAMB</span><h3>{item.subject}</h3><p>2015 objective questions</p></div>
      <div className="resource-actions"><button type="button" className="resource-open" onClick={() => setActive(item)}>Read in browser <Icon name="external" size={14}/></button></div>
    </article>)}</div>
    {active && <div className="pdf-reader-overlay" role="dialog" aria-modal="true" aria-label={active.subject + ' questions'}>
      <button className="pdf-reader-backdrop" aria-label="Close reader" onClick={() => setActive(null)}/>
      <section className="pdf-reader"><header><div><span className="eyebrow">SCIENCE CLASS</span><h2>{active.subject}</h2></div><button className="icon-button" aria-label="Close reader" onClick={() => setActive(null)}><Icon name="close" size={20}/></button></header>
        <iframe title={active.subject + ' objective questions'} src={'/docs/' + active.file + '#toolbar=0&navpanes=0&scrollbar=1'}/>
      </section>
    </div>}
  </div>;
}
export function Dashboard({ history, queued, auth, onExam, onAuth }: { history: HistoryItem[]; queued: number; auth: AuthState | null; onExam: (code: string) => void; onAuth: () => void }) {
  const { dashboard } = usePortalContent();
  const [wallet, setWallet] = useState<{ balanceKobo: number; accounts: Array<{ account_number?: string; accountNumber?: string; bank_name?: string; bankName?: string }> } | null>(null);
  useEffect(() => {
    let live = true;
    if (!auth) { setWallet(null); return; }
    api<{ balanceKobo: number; accounts: Array<{ account_number?: string; accountNumber?: string; bank_name?: string; bankName?: string }> }>('/wallet', { token: auth.token })
      .then(result => { if (live) setWallet(result); }).catch(() => { if (live) setWallet(null); });
    return () => { live = false; };
  }, [auth]);
  const complete = history.filter(h => h.status === 'SUBMITTED').length;
  const active = history.filter(h => h.status !== 'SUBMITTED').length;
  const metrics = [
    { icon: 'award', tone: 'violet', label: 'Completed sessions', value: auth ? complete : '—' },
    { icon: 'clock', tone: 'mint', label: 'In progress', value: auth ? active : '—' },
    { icon: 'cloud', tone: 'peach', label: 'Answers waiting to sync', value: queued }
  ];
  return <>
    <section className="hero dashboard-hero">
      <div className="hero-copy"><span className="hero-tag"><Icon name="spark" size={14}/> STUDENT WORKSPACE</span>
        <h1>{dashboard.headline}</h1>
        <p>{dashboard.description}</p>
        <div className="hero-actions"><button className="button hero-button" onClick={() => navigate('practice')}>Start practice <Icon name="arrow" size={18}/></button>
          <button className="hero-link" onClick={() => navigate('bank')}>Explore questions <Icon name="chevron" size={16}/></button></div>
      </div>
      <div className="dashboard-wallet"><span>AVAILABLE BALANCE</span><strong>{auth ? wallet ? '₦' + (wallet.balanceKobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 }) : auth.offline || !navigator.onLine ? 'Unavailable offline' : '₦0.00' : 'Sign in to view'}</strong>
        {wallet?.accounts?.length ? <div className="dashboard-wallet-accounts">{wallet.accounts.map((account, i) => { const number = account.account_number || account.accountNumber; return <div className="dashboard-wallet-account" key={(number || '') + i}><div><span>{account.bank_name || account.bankName || 'Bank account'}</span><b>{number || '—'}</b></div><button type="button" aria-label={'Copy ' + (account.bank_name || account.bankName || 'bank') + ' account number'} title="Copy account number" onClick={() => number && void navigator.clipboard.writeText(number)}><Icon name="clipboard" size={16}/></button></div>; })}</div> : <small className="dashboard-wallet-empty">{auth ? 'Your account numbers will appear here when ready.' : 'Sign in to view your account numbers.'}</small>}
        <button className="dashboard-wallet-fund" onClick={() => auth ? navigate('wallet') : onAuth()}>{auth ? 'Fund with exact transfer' : 'Sign in'} <Icon name="arrow" size={15}/></button>
        <button className="dashboard-wallet-details" onClick={() => auth ? navigate('wallet') : onAuth()}>Wallet details <Icon name="arrow" size={14}/></button>
      </div>
    </section>
    <section className="metrics" aria-label="Your progress">{metrics.map(m => <div className="metric-card" key={m.label}>
      <span className={'tile-icon ' + m.tone}><Icon name={m.icon} size={22}/></span><div><strong>{m.value}</strong><small>{m.label}</small></div>
    </div>)}</section>
    {dashboard.showExams && <section className="page-section"><SectionHeading title="Choose an exam" description="Pick a board to begin a focused practice session."/>
      <div className="exam-grid">{Object.keys(examDetails).map(code => <ExamCard key={code} code={code} onClick={() => onExam(code)}/>)}</div>
    </section>}
    <section className="page-section"><SectionHeading title="Study tools" description="Practice is above; use these tools to review questions and progress."/>
      <div className="vtu-grid">{[
        { route: 'bank', icon: 'book', title: 'Question bank', text: 'Browse past questions by subject and year.' },
        { route: 'science-class', icon: 'flask', title: 'Science Class', text: 'Read science objective packs in your browser.' },
        { route: 'results', icon: 'chart', title: 'My results', text: 'Review completed and in-progress sessions.' },
      ].map(item => <a className="panel vtu-card" key={item.route} href={'#/' + item.route}>
        <span className="service-link-icon"><Icon name={item.icon} size={24}/></span><h2>{item.title}</h2><p>{item.text}</p>
      </a>)}</div>
    </section>
    <section className="page-section"><SectionHeading title="Learning support" description="Find a teacher, books and practical help when you need it."/>
      <div className="vtu-grid">{[
        { route: 'teachers', icon: 'user', title: 'Teachers', text: 'Book extra lessons or apply to teach.' },
        { route: 'library', icon: 'book', title: 'Books & novels', text: 'Read textbooks, study guides and novels.' },
        { route: 'help', icon: 'help', title: 'Student help desk', text: 'Get help checking results and completing applications.' },
        { route: 'news', icon: 'flag', title: 'Education news', text: 'JAMB, WAEC, NECO, admission and scholarship updates.' },
      ].map(item => <a className="panel vtu-card" key={item.route} href={'#/' + item.route}>
        <span className="service-link-icon"><Icon name={item.icon} size={24}/></span><h2>{item.title}</h2><p>{item.text}</p>
      </a>)}</div>
    </section>
    {dashboard.showServices && <ServicesPanel/>}
    {dashboard.showActivity && <section className="page-section"><SectionHeading title="Recent activity" description="Your latest practice and exam sessions." action={<button className="text-button" onClick={() => navigate('results')}>View all <Icon name="arrow" size={16}/></button>}/>
      <div className="panel">{history.length ? <HistoryList items={history.slice(0, 4)}/> :
        <Empty title={auth ? 'No sessions yet' : 'Your progress will appear here'} text={auth ? 'Start a practice session to begin your activity history.' : 'Sign in to save sessions and track your results.'}
          action={!auth ? <button className="text-button" onClick={onAuth}>Sign in <Icon name="arrow" size={16}/></button> : undefined}/>}</div>
    </section>}
  </>;
}
export function PracticePage({ catalog, selectedExam, setSelectedExam, preset, auth, onAuth }: { catalog: ExamBody[]; selectedExam: string; setSelectedExam: (s: string) => void; preset: PracticePreset | null; auth: AuthState | null; onAuth: () => void }) {
  const body = catalog.find(b => b.code === selectedExam);
  const initialSubjects = () => [...new Set([...(selectedExam === 'JAMB' ? ['ENG'] : []), ...(preset?.subject ? [preset.subject] : [])])];
  const [area, setArea] = useState<StudyArea | ''>(() => preset?.area ?? readStudyArea(selectedExam));
  const [subjects, setSubjects] = useState<string[]>(initialSubjects);
  const [year, setYear] = useState<number | ''>('');
  const [yearOptions, setYearOptions] = useState<number[]>(fallbackQuestionYears);
  const [mode, setMode] = useState<Mode>('PRACTICE');
  const [feedbackLanguage, setFeedbackLanguage] = useState<FeedbackLanguage>(() => readFeedbackLanguage(auth?.user.id));
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [minutes, setMinutes] = useState(10);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [offlineStatus, setOfflineStatus] = useState('');
  const [offlinePacks, setOfflinePacks] = useState<PreparedOfflinePractice[]>([]);
  const [offlinePacksReady, setOfflinePacksReady] = useState(false);
  useEffect(() => {
    const nextSubjects = initialSubjects();
    setSubjects(nextSubjects); setCounts(Object.fromEntries(nextSubjects.map(code => [code, code === 'ENG' ? 60 : 40])));
    setArea(preset?.area ?? readStudyArea(selectedExam)); setYear(''); setError(''); setOfflineStatus('');
    if (preset?.area && hasStudyAreas(selectedExam)) rememberStudyArea(selectedExam, preset.area);
  }, [selectedExam, preset]);
  useEffect(() => { setFeedbackLanguage(readFeedbackLanguage(auth?.user.id)); }, [auth?.user.id]);
  useEffect(() => {
    let live = true;
    setOfflinePacksReady(false);
    if (!auth) { setOfflinePacks([]); setOfflinePacksReady(true); return; }
    void metaGet<PreparedOfflinePractice[]>(offlinePracticesKey(auth.user.id)).then(packs => { if (live) { setOfflinePacks(packs ?? []); setOfflinePacksReady(true); } }).catch(() => { if (live) setOfflinePacksReady(true); });
    return () => { live = false; };
  }, [auth?.user.id]);
  useEffect(() => {
    if (!auth) { setYearOptions(fallbackQuestionYears); return; }
    let live = true;
    api<{ years: number[] }>('/questions/years?exam=' + encodeURIComponent(selectedExam), { token: auth.token })
      .then(data => { if (live) setYearOptions(data.years?.length ? data.years : fallbackQuestionYears); })
      .catch(() => { if (live) setYearOptions(fallbackQuestionYears); });
    return () => { live = false; };
  }, [auth, selectedExam]);
  const visible = body ? (hasStudyAreas(selectedExam) ? subjectsForArea(body.subjects, area) : body.subjects) : [];
  function changeArea(next: StudyArea) {
    setArea(next); rememberStudyArea(selectedExam, next); setError('');
    const allowed = new Set(subjectsForArea(body?.subjects ?? [], next).map(s => s.code));
    setSubjects(old => old.filter(code => allowed.has(code)));
  }
  function toggle(code: string) {
    if (selectedExam === 'JAMB' && code === 'ENG') return;
    if (subjects.includes(code)) {
      setSubjects(subjects.filter(s => s !== code));
      setCounts(current => { const next = { ...current }; delete next[code]; return next; });
      return;
    }
    if (subjects.length >= (selectedExam === 'JAMB' ? 4 : 9)) return;
    setSubjects([...subjects, code]);
    setCounts(current => ({ ...current, [code]: code === 'ENG' ? 60 : 40 }));
  }
  const questionLimit = (code: string) => code === 'ENG' ? 60 : 40;
  const questionChoices = (code: string) => code === 'ENG' ? [10, 20, 30, 40, 50, 60] : [10, 20, 30, 40];
  const missingSubjectCount = selectedExam === 'JAMB' && subjects.length !== 4;
  const unavailableSelectedSubject = subjects.find(code => !visible.some(s => s.code === code && s.questionCount !== 0));
  const setupIssue = !body ? 'Exam subjects are still loading.'
    : missingSubjectCount ? `JAMB needs 4 subjects including Use of English. You have selected ${subjects.length} of 4.`
    : selectedExam === 'JAMB' && !subjects.includes('ENG') ? 'Use of English is compulsory for JAMB.'
    : subjects.length === 0 ? 'Choose at least one subject to continue.'
    : unavailableSelectedSubject ? `${body.subjects.find(s => s.code === unavailableSelectedSubject)?.name || unavailableSelectedSubject} has no published questions yet. Choose another subject.`
    : mode === 'PRACTICE' && year === '' ? 'Choose a question year for Practice mode.'
    : '';
  const valid = !setupIssue;
  const request = {
    exam: selectedExam, subjects, mode: 'PRACTICE' as const, shuffleQuestions, shuffleOptions,
    questionCounts: Object.fromEntries(subjects.map(code => [code, counts[code] ?? questionLimit(code)])),
    durationMinutes: minutes, year: year === '' ? undefined : year,
  };
  const settingsKey = JSON.stringify([selectedExam, [...subjects].sort().map(code => [code, counts[code] ?? questionLimit(code)]), year, minutes, shuffleQuestions, shuffleOptions]);
  const offlineMode = !!auth && (auth.offline || !navigator.onLine);
  const savedSettings = offlinePacks.find(item => item.settingsKey === settingsKey);
  const canStart = offlineMode ? offlinePacksReady && mode === 'PRACTICE' && !!savedSettings : valid;
  async function prepareOffline() {
    if (!auth || auth.offline || !navigator.onLine) { setOfflineStatus('Sign in while online to prepare an offline practice.'); return; }
    if (!valid || mode !== 'PRACTICE') return;
    setBusy(true); setError(''); setOfflineStatus('');
    try {
      const pack = await api<{ exam: string; mode: 'PRACTICE'; durationSec: number; subjects: SessionSubject[] }>('/sessions/offline-pack', { token: auth.token, method: 'POST', body: request, timeoutMs: 60000 });
      const key = offlinePracticesKey(auth.user.id);
      const existing = await metaGet<PreparedOfflinePractice[]>(key) ?? [];
      const previous = existing.find(item => item.settingsKey === settingsKey);
      const prepared: PreparedOfflinePractice = { id: previous?.id ?? crypto.randomUUID(), settingsKey, request: { exam: request.exam, subjects: [...request.subjects], ...(request.year ? { year: request.year } : {}) }, pack, savedAt: new Date().toISOString() };
      const next = [prepared, ...existing.filter(item => item.id !== prepared.id)];
      await metaPut(key, next);
      setOfflinePacks(next);
      const images = await cacheQuestionImages(pack).catch(() => null);
      setOfflineStatus(images && images.saved === images.total ? 'Practice saved on this device. You can start it without internet.' : 'Practice saved. Some question images could not be saved and may need internet.');
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  async function startSavedOffline(prepared?: PreparedOfflinePractice) {
    if (!auth) { onAuth(); return; }
    if (!prepared) { setError('Choose a saved practice above, or connect and prepare these settings for offline use.'); return; }
    setBusy(true); setError('');
    try {
      const startedAt = new Date();
      const id = crypto.randomUUID();
      const session: Session = { sessionId: id, exam: prepared.pack.exam, mode: 'PRACTICE', startedAt: startedAt.toISOString(), deadline: new Date(startedAt.getTime() + prepared.pack.durationSec * 1000).toISOString(), durationSec: prepared.pack.durationSec, subjects: prepared.pack.subjects, feedbackLanguage };
      await saveSession(auth.user.id, session, [], true);
      navigate('session/' + id);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }
  async function removeSavedOffline(id: string) {
    if (!auth) return;
    try {
      const key = offlinePracticesKey(auth.user.id);
      const current = await metaGet<PreparedOfflinePractice[]>(key) ?? [];
      const next = current.filter(item => item.id !== id);
      await metaPut(key, next); setOfflinePacks(next);
    } catch (e) { setError(messageOf(e)); }
  }
  async function start() {
    if (!auth) { onAuth(); return; }
    if (!offlinePacksReady && (auth.offline || !navigator.onLine)) { setError('Loading saved offline practices. Please try again in a moment.'); return; }
    if (auth.offline || !navigator.onLine) {
      if (mode !== 'PRACTICE') { setError('Exam mode needs a connection. You can start a saved practice above.'); return; }
      await startSavedOffline(offlinePacks.find(item => item.settingsKey === settingsKey)); return;
    }
    if (!valid) return;
    setBusy(true); setError('');
    try {
      const session = await api<Session>('/sessions', { token: auth.token, method: 'POST', body: mode === 'PRACTICE' ? request : {
        exam: selectedExam, subjects, mode, shuffleQuestions, shuffleOptions,
      } });
      await saveSession(auth.user.id, { ...session, feedbackLanguage: mode === 'PRACTICE' ? feedbackLanguage : 'EN' });
      navigate('session/' + session.sessionId);
    } catch (e) {
      const savedOffline = savedSettings;
      if (savedOffline && ((e instanceof ApiError && e.unreachable) || !navigator.onLine)) await startSavedOffline(savedOffline);
      else setError(messageOf(e));
    } finally { setBusy(false); }
  }
  return <div className="content-page cbt-setup-page">
    <div className="page-title"><span className="eyebrow">CBT PRACTICE SETUP</span><h1>Set up your CBT session</h1><p>Choose your exam board, subjects, question year and session pace.</p></div>
    {auth && offlinePacks.length > 0 && <section className="panel offline-practice-list"><strong>Saved offline practices</strong>{offlinePacks.map(prepared => <div className="offline-practice-card" key={prepared.id}><div><strong>{prepared.pack.exam} · {prepared.request.year || 'Practice'}</strong><p>{prepared.pack.subjects.map(subject => subject.name).join(', ')}</p><small>Saved {new Date(prepared.savedAt).toLocaleString()}</small></div><div className="offline-practice-actions"><button className="button primary" disabled={busy} onClick={() => { void startSavedOffline(prepared); }}>Start saved practice <Icon name="arrow" size={17}/></button><button className="button secondary" disabled={busy} onClick={() => { void removeSavedOffline(prepared.id); }}>Remove</button></div></div>)}</section>}
    <section className="panel setup-panel"><div className="step-heading"><span>1</span><div><h2>Exam board</h2><p>Choose the exam you are preparing for.</p></div></div>
      <div className="exam-grid">{Object.keys(examDetails).map(code => <ExamCard key={code} code={code} selected={selectedExam === code} onClick={() => setSelectedExam(code)}/>)}</div>
    </section>
    <section className="panel setup-panel"><div className="step-heading"><span>2</span><div><h2>Subjects</h2><p>{selectedExam === 'JAMB' ? 'Select four subjects. English is compulsory.' : 'Choose a study area, then select one to nine subjects.'} · {subjects.length} selected</p></div></div>
      {!body ? <p className="notice">Connect to the API to load available subjects.</p> : <>
        {hasStudyAreas(selectedExam) && <StudyAreaPicker area={area} subjects={body.subjects} onChange={changeArea}/>}
        {(!hasStudyAreas(selectedExam) || !!area) && <>
          {hasStudyAreas(selectedExam) && visible.some(isGeneral) && <h3 className="subject-group-title">General subjects</h3>}
          {[true, false].map(general => {
            const group = hasStudyAreas(selectedExam) ? visible.filter(s => isGeneral(s) === general) : general ? visible : [];
            if (!group.length) return null;
            return <div key={String(general)}>
              {hasStudyAreas(selectedExam) && !general && <h3 className="subject-group-title">{area === 'ALL' ? 'Other available subjects' : 'Study area subjects'}</h3>}
              <div className="subject-chips cbt-subject-picker">{group.map(s => <button key={s.id} type="button" aria-pressed={subjects.includes(s.code)} className={'subject-chip ' + (subjects.includes(s.code) ? 'chosen' : '')}
                onClick={() => toggle(s.code)} disabled={(selectedExam === 'JAMB' && s.code === 'ENG') || (!subjects.includes(s.code) && (s.questionCount === 0 || subjects.length >= (selectedExam === 'JAMB' ? 4 : 9)))}>
                <span className="cbt-subject-check" aria-hidden="true">{subjects.includes(s.code) && <Icon name="check" size={13}/>}</span><span>{s.name}{selectedExam === 'JAMB' && s.code === 'ENG' ? ' · Required' : ''}</span><small>{s.questionCount === 0 ? 'No questions yet' : s.questionCount !== undefined ? s.questionCount + (s.questionCount === 1 ? ' question' : ' questions') : 'Available'}</small>
              </button>)}</div>
            </div>;
          })}
          {visible.length > 0 && visible.every(s => s.questionCount === 0) && <p className="notice">No published questions are available for these subjects yet.</p>}
        </>}
      </>}
    </section>
    <section className="panel setup-panel cbt-session-settings"><div className="step-heading"><span>3</span><div><h2>Session settings</h2><p>Pick your question count, learning mode and time limit.</p></div></div>
      <div className="mode-grid">{(['PRACTICE', 'EXAM'] as Mode[]).map(m => <button key={m} className={'mode-card ' + (mode === m ? 'chosen' : '')} onClick={() => setMode(m)}>
        <Icon name={m === 'PRACTICE' ? 'book' : 'clipboard'}/><span><strong>{m === 'PRACTICE' ? 'Practice mode' : 'Exam mode'}</strong><small>{m === 'PRACTICE' ? 'Check an answer when you are ready.' : 'Review answers after submitting.'}</small></span>
      </button>)}</div>
      {mode === 'PRACTICE' && <>
        <div className="field-row cbt-common-settings"><label>Answer feedback language<select value={feedbackLanguage} onChange={event => { const next = event.target.value as FeedbackLanguage; setFeedbackLanguage(next); saveFeedbackLanguage(auth?.user.id, next); }}><option value="EN">English</option><option value="HA">Hausa</option></select></label></div>
        <div className="field-row cbt-common-settings"><label>Question year<select value={year} onChange={e => setYear(e.target.value ? Number(e.target.value) : '')}><option value="">Choose a year</option>{yearOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></label>
          <label>Time limit<select value={minutes} onChange={e => setMinutes(Number(e.target.value))}>{[10, 20, 30, 45, 60, 90, 120].map(n => <option key={n} value={n}>{n < 60 ? `${n} minutes` : n === 60 ? '1 hour' : n === 90 ? '1 hour 30 minutes' : '2 hours'}</option>)}</select></label></div>
        {subjects.length > 0 && <div className="cbt-subject-counts"><div className="cbt-settings-caption"><strong>Questions for each subject</strong><span>English supports up to 60; other subjects up to 40.</span></div>
          {subjects.map(code => {
            const subject = body?.subjects.find(item => item.code === code);
            const limit = questionLimit(code);
            return <label className="cbt-subject-count-row" key={code}><span><strong>{subject?.name ?? code}</strong><small>{subject?.questionCount ?? 0} questions currently available · up to {limit} per session</small></span>
              <select aria-label={`Questions for ${subject?.name ?? code}`} value={Math.min(counts[code] ?? limit, limit)} onChange={e => setCounts(current => ({ ...current, [code]: Number(e.target.value) }))}>
                {questionChoices(code).map(n => <option key={n} value={n}>{n} questions</option>)}
              </select>
            </label>;
          })}</div>}
        <div className="cbt-shuffle-settings"><label><input type="checkbox" checked={shuffleQuestions} onChange={e => setShuffleQuestions(e.target.checked)}/> Shuffle questions</label><label><input type="checkbox" checked={shuffleOptions} onChange={e => setShuffleOptions(e.target.checked)}/> Shuffle options</label></div>
        <details className="cbt-instructions"><summary>Read CBT instructions</summary><ul><li>Choose one answer for each question. Your answers save as you work.</li><li>Use the question numbers to jump between questions, and flag items to revisit.</li><li>Submit when you are ready; the timer ends the session automatically.</li></ul></details>
      </>}
      {mode === 'EXAM' && <p className="notice">Exam mode uses the configured question counts and timer for {selectedExam}. JAMB needs four subjects including Use of English. If fewer published questions are available for a subject, the session will use the available questions.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {offlineStatus && <p className="notice" role="status">{offlineStatus}</p>}
      <div className="setup-footer"><span className={!canStart ? 'setup-requirement' : ''} role={!canStart ? 'status' : undefined}>{offlineMode ? savedSettings ? 'Saved practice is ready to start on this device.' : 'Connect and prepare this practice for offline use first, or start a saved practice above.' : setupIssue || (mode === 'EXAM' ? `${subjects.length} subject${subjects.length === 1 ? '' : 's'} selected · exam timer starts when you begin` : 'Choose a year and subjects with published questions to continue.')}</span><div className="setup-actions">{mode === 'PRACTICE' && <button className="button secondary" disabled={!valid || busy || !auth || auth.offline || !navigator.onLine} onClick={() => { void prepareOffline(); }}>{busy ? 'Preparing…' : 'Prepare offline practice'}</button>}<button className="button primary" title={!canStart ? offlineMode ? 'Prepare this practice while online or select a saved practice.' : setupIssue : undefined} disabled={!canStart || busy} onClick={start}>{busy ? 'Starting…' : auth ? 'Start session' : 'Sign in to start'} <Icon name="arrow" size={18}/></button></div></div>
    </section>
  </div>;
}

interface BankQuestion { id: string; stem: string; imageUrl: string | null; year: number | null; isStarter?: boolean; subject: { code: string; name: string }; options: Option[] }
export function BankPage({ catalog, auth, onAuth }: { catalog: ExamBody[]; auth: AuthState | null; onAuth: () => void }) {
  const [exam, setExam] = useState('JAMB');
  const [area, setArea] = useState<StudyArea | ''>('');
  const [subject, setSubject] = useState('');
  const [year, setYear] = useState<number | ''>('');
  const [yearOptions, setYearOptions] = useState<number[]>(fallbackQuestionYears);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<BankQuestion[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});
  const body = catalog.find(b => b.code === exam);
  const ready = !hasStudyAreas(exam) || !!area;
  const available = body ? (hasStudyAreas(exam) ? subjectsForArea(body.subjects, area) : body.subjects) : [];
  function changeExam(next: string) {
    setExam(next); setArea(readStudyArea(next)); setSubject(''); setYear(''); setPage(1);
  }
  function changeArea(next: StudyArea) {
    setArea(next); rememberStudyArea(exam, next); setSubject(''); setYear(''); setPage(1);
  }
  useEffect(() => {
    if (!auth || !ready) { setYearOptions(fallbackQuestionYears); return; }
    let live = true;
    const params = new URLSearchParams({ exam, ...(subject ? { subject } : {}), ...(hasStudyAreas(exam) && area && area !== 'ALL' ? { area } : {}) });
    api<{ years: number[] }>('/questions/years?' + params, { token: auth.token })
      .then(data => { if (live) setYearOptions(data.years?.length ? data.years : fallbackQuestionYears); })
      .catch(() => { if (live) setYearOptions(fallbackQuestionYears); });
    return () => { live = false; };
  }, [auth, exam, area, subject, ready]);
  useEffect(() => {
    if (!auth || !ready) { setItems([]); setTotal(0); setLoading(false); setError(''); return; }
    let live = true;
    setLoading(true); setError(''); setItems([]); setFeedback({}); setChoices({});
    const query = new URLSearchParams({ exam, page: String(page), limit: '10', ...(subject ? { subject } : {}), ...(year ? { year: String(year) } : {}),
      ...(hasStudyAreas(exam) && area && area !== 'ALL' ? { area } : {}) });
    api<{ items: BankQuestion[]; total: number }>('/questions?' + query, { token: auth.token })
      .then(data => { if (live) { setItems(data.items); setTotal(data.total); } })
      .catch(e => { if (live) setError(messageOf(e)); }).finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [auth, exam, area, subject, year, page, ready]);
  async function check(id: string) {
    try {
      const result = await api<Omit<Feedback, 'questionId'>>('/questions/' + id + '/check', { token: auth?.token, method: 'POST', body: { label: choices[id] } });
      setFeedback(old => ({ ...old, [id]: { ...result, questionId: id } }));
    } catch (e) { setError(messageOf(e)); }
  }
  return <div className="content-page"><div className="page-title"><span className="eyebrow">QUESTION LIBRARY</span><h1>Question bank</h1><p>Explore published questions and check your answers.</p></div>
    {!auth ? <div className="panel"><Empty icon="book" title="Sign in to explore" text="Your account gives you access to the question bank." action={<button className="button primary" onClick={onAuth}>Sign in <Icon name="arrow" size={16}/></button>}/></div> : <>
      <div className="panel bank-filters">
        <div className="filter-bar"><label>Exam board<select value={exam} onChange={e => changeExam(e.target.value)}>{Object.keys(examDetails).map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Subject<select value={subject} disabled={!ready} onChange={e => { setSubject(e.target.value); setYear(''); setPage(1); }}><option value="">{hasStudyAreas(exam) ? 'All subjects in area' : 'All subjects'}</option>{available.map(s => <option key={s.id} value={s.code}>{s.name}</option>)}</select></label>
          <label>Year<select value={year} disabled={!ready} onChange={e => { setYear(e.target.value ? Number(e.target.value) : ''); setPage(1); }}><option value="">All years</option>{yearOptions.map(option => <option key={option} value={option}>{option}</option>)}</select></label></div>
        {hasStudyAreas(exam) && body && <StudyAreaPicker area={area} subjects={body.subjects} onChange={changeArea}/>}
      </div>
      {loading && <p className="notice">Loading questions…</p>}{error && <p className="error" role="alert">{error}</p>}
      {ready && !loading && !error && !items.length && <div className="panel"><Empty title="No questions found" text="Try a different subject or check back when questions are published."/></div>}
      <div className="question-stack">{items.map((q, i) => <article className="panel question-panel" key={q.id}><div className="question-meta"><span>{q.subject.name}{q.year ? ' · ' + q.year : ''}{q.isStarter ? ' · Starter practice' : ''}</span><span>Question {(page - 1) * 10 + i + 1}</span></div><h2>{q.stem}</h2>
        {q.imageUrl && <img className="question-image" src={q.imageUrl} alt="Question illustration"/>}
        <div className="options">{q.options.map(o => <button key={o.label} className={'option ' + (choices[q.id] === o.label ? 'chosen' : '')} onClick={() => { setChoices(old => ({ ...old, [q.id]: o.label })); setFeedback(old => { const copy = { ...old }; delete copy[q.id]; return copy; }); }}><b>{o.label}</b>{o.text}</button>)}</div>
        <button className="button secondary" disabled={!choices[q.id]} onClick={() => check(q.id)}>Check answer</button>
        {feedback[q.id] && <p className={'feedback ' + (feedback[q.id].correct ? 'correct' : 'incorrect')}>{feedback[q.id].correct ? 'Correct!' : 'Correct answer: ' + feedback[q.id].correctLabel} {feedback[q.id].explanation}</p>}
      </article>)}</div>
      {total > 10 && <div className="pagination"><button className="button secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(total / 10)}</span><button className="button secondary" disabled={page * 10 >= total} onClick={() => setPage(page + 1)}>Next</button></div>}
    </>}
  </div>;
}
export function ResultsPage({ history, auth, onAuth }: { history: HistoryItem[]; auth: AuthState | null; onAuth: () => void }) {
  return <div className="content-page"><div className="page-title"><span className="eyebrow">YOUR RECORD</span><h1>My results</h1><p>Review completed sessions or continue a session in progress.</p></div>
    <div className="panel">{!auth ? <Empty icon="chart" title="Sign in to see your results" text="Your sessions are linked to your student account." action={<button className="button primary" onClick={onAuth}>Sign in</button>}/> :
      history.length ? <HistoryList items={history}/> : <Empty icon="chart" title="No results yet" text="Complete a session to see your scores here." action={<button className="text-button" onClick={() => navigate('practice')}>Start practice <Icon name="arrow" size={16}/></button>}/>}</div>
  </div>;
}
