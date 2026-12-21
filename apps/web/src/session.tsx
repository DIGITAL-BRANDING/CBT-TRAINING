import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, messageOf } from './api';
import { Empty, navigate } from './pages';
import { editAnswer, getSession, metaGet, metaPut, requestSubmit, saveSession, syncQueue } from './storage';
import type { Answer, AuthState, Result, SavedSession, Session } from './types';
import { Modal } from './ui';
import { Icon } from './visuals';

export function SessionPage({ id, auth, onAuth }: { id: string; auth: AuthState | null; onAuth: () => void }) {
  const [saved, setSaved] = useState<SavedSession>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [confirm, setConfirm] = useState(false);
  const [working, setWorking] = useState(false);
  const userId = auth?.user.id;
  useEffect(() => {
    if (!auth || !userId) { setLoading(false); return; }
    let live = true;
    const refresh = () => { void getSession(userId, id).then(s => { if (live) setSaved(s); }).catch(e => { if (live) setError(messageOf(e)); }); };
    async function load() {
      setLoading(true); setError('');
      try {
        let local = await getSession(userId!, id);
        if (!local) {
          const remote = await api<Session & { answers?: Answer[]; status?: string }>('/sessions/' + id, { token: auth!.token });
          if (remote.status === 'SUBMITTED') { navigate('result/' + id); return; }
          await saveSession(userId!, remote, remote.answers || []);
          local = await getSession(userId!, id);
        }
        if (live) setSaved(local);
      } catch (e) { if (live) setError(messageOf(e)); } finally { if (live) setLoading(false); }
    }
    void load();
    window.addEventListener('kindness-storage', refresh);
    return () => { live = false; window.removeEventListener('kindness-storage', refresh); };
  }, [id, auth, userId]);
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    if (saved?.result) navigate('result/' + id);
  }, [saved?.result, id]);
  useEffect(() => {
    if (auth && saved && !saved.pendingSubmit && !saved.result && now >= Date.parse(saved.session.deadline)) {
      void requestSubmit(auth.user.id, id).then(() => syncQueue(auth)).catch(e => setError(messageOf(e)));
    }
  }, [now, auth, saved, id]);
  const questions = useMemo(() => saved?.session.subjects.flatMap(s => s.questions.map(q => ({ ...q, subject: s.code }))) || [], [saved?.session]);
  const change = useCallback(async (questionId: string, patch: Partial<Pick<Answer, 'optionLabel' | 'flagged'>>) => {
    if (!auth) return;
    try { await editAnswer(auth.user.id, id, questionId, patch); setError(''); void syncQueue(auth); }
    catch (e) { setError(messageOf(e)); }
  }, [auth, id]);
  async function submit() {
    if (!auth) return;
    setWorking(true);
    try { await requestSubmit(auth.user.id, id); setConfirm(false); const issue = await syncQueue(auth); if (issue) setError(issue); }
    catch (e) { setError(messageOf(e)); } finally { setWorking(false); }
  }
  if (!auth) return <div className="panel"><Empty title="Sign in to open this session" text="Your saved work is linked to your account." action={<button className="button primary" onClick={onAuth}>Sign in</button>}/></div>;
  if (loading) return <p className="notice">Loading session…</p>;
  if (!saved || !questions.length) return <div className="panel"><Empty title="Session unavailable" text={error || 'Connect to load this session.'} action={<button className="text-button" onClick={() => navigate('results')}>Back to results</button>}/></div>;
  const q = questions[Math.min(index, questions.length - 1)];
  const answer = saved.answers[q.id];
  const seconds = Math.max(0, Math.ceil((Date.parse(saved.session.deadline) - now) / 1000));
  const answered = questions.filter(x => !!saved.answers[x.id]?.optionLabel).length;
  const flagged = questions.filter(x => !!saved.answers[x.id]?.flagged).length;
  const locked = saved.pendingSubmit || seconds <= 0;
  const feedback = saved.feedback[q.id];
  return <div className="content-page session-page">
    <div className="session-heading"><div className="page-title"><span className="eyebrow">{saved.session.exam} · {saved.session.mode === 'PRACTICE' ? 'PRACTICE' : 'EXAM'}</span><h1>Session workspace</h1><p>{answered} of {questions.length} questions answered</p></div>
      <div className={'timer ' + (seconds < 60 ? 'urgent' : '')}><Icon name="clock"/>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</div></div>
    <div className="progress-track"><span style={{ width: (answered / questions.length * 100) + '%' }}/></div>
    {error && <p className="error" role="alert">{error}</p>}
    {saved.syncError && <p className="notice">{saved.syncError}</p>}
    {saved.pendingSubmit && <div className="notice"><strong>Submission queued.</strong> Your work will be submitted when the connection returns. <button className="text-button" onClick={() => { void syncQueue(auth).then(issue => { if (issue) setError(issue); }); }}>Retry sync</button></div>}
    <div className="session-layout"><div className="panel question-panel">
      <div className="question-meta"><span>{q.subject}{q.isStarter ? ' · Starter practice' : ''}</span><span>Question {index + 1} of {questions.length}</span></div>
      <h2>{q.stem}</h2>
      {q.imageUrl && <img className="question-image" src={q.imageUrl} alt="Question illustration"/>}
      <div className="options">{q.options.map(o => <button key={o.label} disabled={locked} aria-pressed={answer?.optionLabel === o.label} className={'option ' + (answer?.optionLabel === o.label ? 'chosen' : '')} onClick={() => { void change(q.id, { optionLabel: o.label }); }}><b>{o.label}</b>{o.text}</button>)}</div>
      {feedback && saved.session.mode === 'PRACTICE' && <p className={'feedback ' + (feedback.correct ? 'correct' : 'incorrect')}>{feedback.correct ? 'Correct!' : 'Correct answer: ' + feedback.correctLabel} {feedback.explanation}</p>}
      {saved.session.mode === 'PRACTICE' && answer?.optionLabel && !feedback && <p className="notice">Feedback will appear after sync.</p>}
      <div className="question-controls"><button className={'button secondary ' + (answer?.flagged ? 'flagged' : '')} disabled={locked} onClick={() => { void change(q.id, { flagged: !answer?.flagged }); }}><Icon name="flag" size={17}/>{answer?.flagged ? 'Flagged' : 'Flag'}</button>
        {answer?.optionLabel && <button className="text-button" disabled={locked} onClick={() => { void change(q.id, { optionLabel: null }); }}>Clear answer</button>}
      </div>
      <div className="question-nav"><button className="button secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>Previous</button>
        <button className="button primary" onClick={() => index < questions.length - 1 ? setIndex(index + 1) : setConfirm(true)}>{index < questions.length - 1 ? 'Next question' : 'Review & submit'} <Icon name="arrow" size={17}/></button></div>
    </div><aside className="panel navigator"><h2>Question navigator</h2><p>Jump to any question.</p>
      {saved.session.subjects.map(s => <div className="nav-subject" key={s.code}><strong>{s.name}</strong><div className="number-grid">{s.questions.map(x => {
        const n = questions.findIndex(z => z.id === x.id), a = saved.answers[x.id];
        return <button key={x.id} aria-label={'Question ' + (n + 1)} aria-current={n === index ? 'step' : undefined} className={(a?.optionLabel ? 'answered ' : '') + (a?.flagged ? 'marked ' : '') + (n === index ? 'current' : '')} onClick={() => setIndex(n)}>{n + 1}</button>;
      })}</div></div>)}
      <div className="legend"><span><i className="legend-answered"/>Answered</span><span><i className="legend-flag"/>Flagged</span></div>
      <button className="button primary full" disabled={saved.pendingSubmit} onClick={() => setConfirm(true)}>Review & submit</button>
    </aside></div>
    {confirm && <Modal title="Submit this session?" onClose={() => setConfirm(false)}>
      <p className="modal-copy">You have answered {answered} of {questions.length} questions and flagged {flagged}. Once submitted, your answers cannot be changed.</p>
      <div className="modal-actions"><button className="button secondary" onClick={() => setConfirm(false)}>Keep working</button><button className="button primary" disabled={working} onClick={submit}>{working ? 'Submitting…' : 'Submit session'}</button></div>
    </Modal>}
  </div>;
}
export function ResultPage({ id, auth, onAuth }: { id: string; auth: AuthState | null; onAuth: () => void }) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('ALL');
  useEffect(() => {
    if (!auth) return;
    let live = true;
    async function load() {
      try {
        const key = auth!.user.id + ':result:' + id;
        const local = (await getSession(auth!.user.id, id))?.result || await metaGet<Result>(key);
        if (local) { if (live) setResult(local); return; }
        const remote = await api<Result>('/sessions/' + id + '/result', { token: auth!.token });
        await metaPut(key, remote); if (live) setResult(remote);
      } catch (e) { if (live) setError(messageOf(e)); }
    }
    void load(); return () => { live = false; };
  }, [id, auth]);
  if (!auth) return <div className="panel"><Empty title="Sign in to see results" text="Results belong to your student account." action={<button className="button primary" onClick={onAuth}>Sign in</button>}/></div>;
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!result) return <p className="notice">Loading your result…</p>;
  const review = result.review.filter(r => filter === 'ALL' || (filter === 'CORRECT' ? r.isCorrect : !r.isCorrect));
  return <div className="content-page"><div className="page-title"><span className="eyebrow">SESSION RESULT</span><h1>{result.exam} results</h1><p>Review your answers and focus on the questions that need work.</p></div>
    <div className="score-panel"><span className="tile-icon"><Icon name="award" size={26}/></span><div><small>Total score</small><strong>{result.totalScore} <em>/ {result.maxScore}</em></strong></div></div>
    <div className="score-grid">{result.subjects.map(s => <div className="panel score-card" key={s.code}><strong>{s.name}</strong><span>{s.score}%</span><small>{s.correct} of {s.total} correct</small></div>)}</div>
    <div className="section-heading"><div><h2>Answer review</h2><p>Open a question to see the explanation.</p></div><select aria-label="Filter review" value={filter} onChange={e => setFilter(e.target.value)}><option value="ALL">All answers</option><option value="CORRECT">Correct</option><option value="OTHER">Incorrect / unanswered</option></select></div>
    <div className="review-list">{review.map(r => <details className="panel review-item" key={r.questionId}><summary><span className={'review-badge ' + (r.isCorrect ? 'correct' : 'incorrect')}><Icon name={r.isCorrect ? 'check' : 'close'} size={16}/></span><span><small>{r.subject} · Question {r.position}</small><strong>{r.stem}</strong></span><Icon name="down" size={18}/></summary>
      <div className="review-content">{r.imageUrl && <img className="question-image" src={r.imageUrl} alt="Question illustration"/>}<p>Your answer <b>{r.yourAnswer || 'Unanswered'}</b></p><p>Correct answer <b>{r.correctAnswer || '—'}</b></p>{r.explanation && <p>{r.explanation}</p>}</div>
    </details>)}</div>
    <button className="button secondary" onClick={() => navigate('results')}>Back to results</button>
  </div>;
}
