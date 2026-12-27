import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, messageOf } from './api';
import { Empty, navigate } from './pages';
import { editAnswer, finishLocalPractice, getSession, metaGet, metaPut, requestSubmit, saveSession, syncQueue } from './storage';
import type { Answer, AuthState, Result, SavedSession, Session } from './types';
import { readFeedbackLanguage } from './feedback-language';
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
  const [checkedAnswers, setCheckedAnswers] = useState<Record<string, boolean>>({});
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
      void (async () => {
        if (await finishLocalPractice(auth.user.id, id)) { if (navigator.onLine && auth.token) void syncQueue(auth); return; }
        await requestSubmit(auth.user.id, id);
        await syncQueue(auth);
      })().catch(e => setError(messageOf(e)));
    }
  }, [now, auth, saved, id]);
  const questions = useMemo(() => saved?.session.subjects.flatMap(s => s.questions.map(q => ({ ...q, subject: s.code }))) || [], [saved?.session]);
  const q = questions.length ? questions[Math.min(index, questions.length - 1)] : null;
  const change = useCallback(async (questionId: string, patch: Partial<Pick<Answer, 'optionLabel' | 'flagged'>>) => {
    if (!auth) return;
    if ('optionLabel' in patch) setCheckedAnswers(current => ({ ...current, [questionId]: false }));
    try { await editAnswer(auth.user.id, id, questionId, patch); setError(''); void syncQueue(auth); }
    catch (e) { setError(messageOf(e)); }
  }, [auth, id]);
  const answer = q && saved?.answers[q.id];
  const seconds = saved ? Math.max(0, Math.ceil((Date.parse(saved.session.deadline) - now) / 1000)) : 0;
  const answered = saved ? questions.filter(x => !!saved.answers[x.id]?.optionLabel).length : 0;
  const flagged = saved ? questions.filter(x => !!saved.answers[x.id]?.flagged).length : 0;
  const locked = !saved || saved.pendingSubmit || seconds <= 0;
  const feedback = q && saved?.feedback[q.id];
  const feedbackLanguage = saved?.session.feedbackLanguage ?? readFeedbackLanguage(auth?.user.id);
  useEffect(() => {
    if (!auth || !saved || !q || saved.result) return;
    const activeQuestion = q;
    const activeAnswer = answer;
    function onKeyDown(event: KeyboardEvent) {
      if (confirm) {
        if (event.key === 'Escape') { event.preventDefault(); setConfirm(false); }
        return;
      }
      const target = event.target as HTMLElement | null;
      if (target?.isContentEditable || (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && key === 'enter') {
        if (!locked) { event.preventDefault(); setConfirm(true); }
        return;
      }
      if (key === 'arrowleft' || key === 'pageup' || key === 'p') {
        event.preventDefault(); setIndex(current => Math.max(0, current - 1)); return;
      }
      if (key === 'arrowright' || key === 'pagedown' || key === 'n') {
        event.preventDefault(); setIndex(current => Math.min(questions.length - 1, current + 1)); return;
      }
      if (key === 'home') { event.preventDefault(); setIndex(0); return; }
      if (key === 'end') { event.preventDefault(); setIndex(questions.length - 1); return; }
      if (key === 's') { if (!locked) { event.preventDefault(); setConfirm(true); } return; }
      if (key === 'f') { if (!locked) { event.preventDefault(); void change(activeQuestion.id, { flagged: !activeAnswer?.flagged }); } return; }
      if (locked) return;
      const numericIndex = /^[1-5]$/.test(key) ? Number(key) - 1 : -1;
      const optionLabel = /^[a-e]$/.test(key) ? key.toUpperCase() : activeQuestion.options[numericIndex]?.label;
      if (optionLabel && activeQuestion.options.some(option => option.label === optionLabel)) {
        event.preventDefault(); void change(activeQuestion.id, { optionLabel });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [auth, saved, q, questions.length, confirm, locked, answer?.flagged, change]);
  async function submit() {
    if (!auth) return;
    setWorking(true);
    try {
      setConfirm(false);
      if (await finishLocalPractice(auth.user.id, id)) { if (navigator.onLine && auth.token) void syncQueue(auth); return; }
      await requestSubmit(auth.user.id, id);
      const issue = await syncQueue(auth); if (issue) setError(issue);
    }
    catch (e) { setError(messageOf(e)); } finally { setWorking(false); }
  }
  if (!auth) return <div className="panel"><Empty title="Sign in to open this session" text="Your saved work is linked to your account." action={<button className="button primary" onClick={onAuth}>Sign in</button>}/></div>;
  if (loading) return <p className="notice">Loading session…</p>;
  if (!saved || !q) return <div className="panel"><Empty title="Session unavailable" text={error || 'Connect to load this session.'} action={<button className="text-button" onClick={() => navigate('results')}>Back to results</button>}/></div>;
  const currentSubject = saved.session.subjects.find(subject => subject.code === q.subject);
  const currentSubjectAnswered = currentSubject?.questions.filter(question => !!saved.answers[question.id]?.optionLabel).length || 0;
  return <div className="content-page session-page">
    <div className="cbt-exam-status"><div className="cbt-exam-candidate"><span>{auth.user.name.slice(0, 1).toUpperCase()}</span><div><strong>{auth.user.name}</strong><small>{saved.session.exam} · {saved.session.mode === 'PRACTICE' ? 'Practice' : 'Exam'}</small></div></div>
      <button className="cbt-submit-top" disabled={saved.pendingSubmit} onClick={() => setConfirm(true)}><Icon name="check" size={17}/> Submit</button>
      <div className={'timer ' + (seconds < 60 ? 'urgent' : '')}><Icon name="clock"/>{String(Math.floor(seconds / 60)).padStart(2, '0')}:{String(seconds % 60).padStart(2, '0')}</div></div>
    <div className="progress-track"><span style={{ width: (answered / questions.length * 100) + '%' }}/></div>
    {error && <p className="error" role="alert">{error}</p>}
    {saved.syncError && <p className="notice">{saved.syncError}</p>}
    {saved.pendingSubmit && <div className="notice"><strong>Submission queued.</strong> Your work will be submitted when the connection returns. <button className="text-button" onClick={() => { void syncQueue(auth).then(issue => { if (issue) setError(issue); }); }}>Retry sync</button></div>}
    <div className="cbt-subject-tabs" aria-label="Session subjects">{saved.session.subjects.map(subject => {
      const firstQuestion = questions.findIndex(question => question.subject === subject.code);
      const activeSubject = subject.code === q.subject;
      const subjectAnswered = subject.questions.filter(question => !!saved.answers[question.id]?.optionLabel).length;
      return <button key={subject.code} className={activeSubject ? 'active' : ''} aria-current={activeSubject ? 'page' : undefined} onClick={() => setIndex(firstQuestion)}><span>{subject.name}</span><small>{subjectAnswered}/{subject.questions.length}</small></button>;
    })}</div>
    <div className="panel question-panel cbt-question-panel">
      <div className="question-meta"><span>{currentSubject?.name || q.subject}{q.isStarter ? ' · Starter practice' : ''}</span><span>Question {index + 1} of {questions.length} · {currentSubjectAnswered} answered in this subject</span></div>
      <h2>{q.stem}</h2>
      {q.imageUrl && <img className="question-image" src={q.imageUrl} alt="Question illustration"/>}
      <div className="options cbt-answer-list" role="radiogroup" aria-label="Answer options">{q.options.map(o => <button key={o.label} role="radio" aria-checked={answer?.optionLabel === o.label} disabled={locked} className={'option cbt-answer-option ' + (answer?.optionLabel === o.label ? 'chosen' : '')} onClick={() => { void change(q.id, { optionLabel: o.label }); }}><b>{o.label}</b><span className="cbt-answer-radio" aria-hidden="true"/><span className="cbt-answer-copy">{o.text}</span></button>)}</div>
      {saved.session.mode === 'PRACTICE' && answer?.optionLabel && <button className="button secondary cbt-check-answer" disabled={locked} onClick={() => setCheckedAnswers(current => ({ ...current, [q.id]: !current[q.id] }))}>{checkedAnswers[q.id] ? (feedbackLanguage === 'HA' ? 'Ɓoye amsa' : 'Hide answer') : (feedbackLanguage === 'HA' ? 'Duba amsa' : 'Check answer')}</button>}
      {checkedAnswers[q.id] && feedback && saved.session.mode === 'PRACTICE' && <p className={'feedback ' + (feedback.correct ? 'correct' : 'incorrect')}>{feedback.correct ? (feedbackLanguage === 'HA' ? 'Daidai ne!' : 'Correct!') : (feedbackLanguage === 'HA' ? 'Amsar daidai ita ce: ' : 'Correct answer: ') + feedback.correctLabel}{feedbackLanguage === 'HA' && feedback.explanation ? ' ' + feedback.explanation : ''}</p>}
      {checkedAnswers[q.id] && !feedback && saved.session.mode === 'PRACTICE' && <p className="notice">{!q.correctLabel ? (feedbackLanguage === 'HA' ? 'Ba a saka amsar wannan tambayar ba.' : 'This question does not have an answer key yet.') : (feedbackLanguage === 'HA' ? 'Ba a samu amsar tantancewa ba tukuna.' : 'Answer feedback is not available yet.')}</p>}
      <div className="question-nav"><button className="button secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}><Icon name="chevron" size={17}/> Previous</button>
        <button className="button primary" aria-label={index < questions.length - 1 ? 'Next question' : 'Finish practice and review answers'} onClick={() => index < questions.length - 1 ? setIndex(index + 1) : setConfirm(true)}>{index < questions.length - 1 ? 'Next' : 'Finish practice'} <Icon name="arrow" size={17}/></button></div>
      <div className="question-controls"><button className={'button secondary ' + (answer?.flagged ? 'flagged' : '')} disabled={locked} onClick={() => { void change(q.id, { flagged: !answer?.flagged }); }}><Icon name="flag" size={17}/>{answer?.flagged ? 'Flagged' : 'Flag'}</button>
        {answer?.optionLabel && <button className="text-button" disabled={locked} onClick={() => { void change(q.id, { optionLabel: null }); }}>Clear answer</button>}
      </div>
      <div className="cbt-keyboard-help"><strong>Keyboard shortcuts</strong><span><kbd>A–E</kbd> or <kbd>1–5</kbd> answer</span><span><kbd>←</kbd><kbd>→</kbd> move</span><span><kbd>F</kbd> flag</span><span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> submit</span></div>
    </div><section className="panel navigator cbt-question-navigator"><div className="cbt-navigator-heading"><div><h2>Attempted {answered} / {questions.length}</h2><p>Choose a question number to jump to it.</p></div><div className="legend"><span><i className="legend-answered"/>Answered</span><span><i className="legend-flag"/>Flagged</span><span><i className="legend-current"/>Current</span></div></div>
      {saved.session.subjects.map(s => <div className="nav-subject" key={s.code}><strong>{s.name}</strong><div className="number-grid">{s.questions.map(x => {
        const n = questions.findIndex(z => z.id === x.id), a = saved.answers[x.id];
        return <button key={x.id} aria-label={'Question ' + (n + 1)} aria-current={n === index ? 'step' : undefined} className={(a?.optionLabel ? 'answered ' : '') + (a?.flagged ? 'marked ' : '') + (n === index ? 'current' : '')} onClick={() => setIndex(n)}>{n + 1}</button>;
      })}</div></div>)}
    </section>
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
  const [view, setView] = useState<'SUMMARY' | 'CORRECTIONS'>('SUMMARY');
  useEffect(() => {
    if (!auth) return;
    let live = true;
    setError('');
    const refreshLocal = () => { void getSession(auth.user.id, id).then(saved => { if (live && saved?.result) setResult(saved.result); }).catch(() => {}); };
    async function load() {
      try {
        const key = auth!.user.id + ':result:' + id;
        const local = (await getSession(auth!.user.id, id))?.result || await metaGet<Result>(key);
        if (local) { if (live) setResult(local); return; }
        const remote = await api<Result>('/sessions/' + id + '/result', { token: auth!.token });
        await metaPut(key, remote); if (live) setResult(remote);
      } catch (e) { if (live) setError(messageOf(e)); }
    }
    void load();
    window.addEventListener('kindness-storage', refreshLocal);
    return () => { live = false; window.removeEventListener('kindness-storage', refreshLocal); };
  }, [id, auth]);
  if (!auth) return <div className="panel"><Empty title="Sign in to see results" text="Results belong to your student account." action={<button className="button primary" onClick={onAuth}>Sign in</button>}/></div>;
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!result) return <p className="notice">Loading your result…</p>;
  const total = result.review.length;
  const attempted = result.review.filter(item => !!item.yourAnswer).length;
  const scorePercent = result.maxScore ? Math.round(result.totalScore / result.maxScore * 100) : 0;
  const timeSpent = result.submittedAt ? Math.max(0, Math.round((Date.parse(result.submittedAt) - Date.parse(result.startedAt)) / 1000)) : 0;
  const hours = Math.floor(timeSpent / 3600), minutes = Math.floor((timeSpent % 3600) / 60), seconds = timeSpent % 60;
  const timeLabel = hours ? `${hours}h ${minutes}m ${seconds}s` : minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
  const speed = timeSpent ? (attempted / (timeSpent / 60)).toFixed(1) : '0.0';
  const review = result.review.filter(r => filter === 'ALL' || (filter === 'CORRECT' ? r.isCorrect : !r.isCorrect));
  const feedbackLanguage = readFeedbackLanguage(auth.user.id);
  return <div className="content-page result-page"><div className="page-title"><span className="eyebrow">SESSION RESULT</span><h1>{result.exam} {result.mode === 'PRACTICE' ? 'practice' : 'exam'} result</h1><p>Review your score or open corrections to learn from each question.</p></div>
    {result.status === 'PROVISIONAL' && <p className="notice" role="status">Your result is available now. It will be confirmed with the server when your connection returns.</p>}
    {result.status === 'OFFLINE_SUBMITTED' && <p className="notice" role="status">This practice result is saved on this device.{result.review.some(item => !item.correctAnswer) ? ' Questions without an answer key are excluded from the score and marked in corrections.' : ''}</p>}
    <div className="result-tabs" role="tablist" aria-label="Result sections"><button role="tab" aria-selected={view === 'SUMMARY'} className={view === 'SUMMARY' ? 'active' : ''} onClick={() => setView('SUMMARY')}>Result summary</button><button role="tab" aria-selected={view === 'CORRECTIONS'} className={view === 'CORRECTIONS' ? 'active' : ''} onClick={() => setView('CORRECTIONS')}>Corrections <span>{total}</span></button></div>
    {view === 'SUMMARY' ? <>
      <section className="panel result-summary-panel"><div className="result-rings">
        <div className="result-ring-wrap"><strong>Score</strong><div className="result-ring" style={{ background: `conic-gradient(var(--primary) ${scorePercent}%, #e5e7ef ${scorePercent}% 100%)` }}><span>{scorePercent}%</span></div></div>
        <div className="result-ring-wrap"><strong>Attempted</strong><div className="result-ring" style={{ background: `conic-gradient(#ee5a32 ${total ? attempted / total * 100 : 0}%, #e5e7ef ${total ? attempted / total * 100 : 0}% 100%)` }}><span>{total ? Math.round(attempted / total * 100) : 0}%</span></div></div>
      </div><div className="result-facts"><div><span>Total score</span><strong>{result.totalScore} / {result.maxScore}</strong></div><div><span>Questions attempted</span><strong>{attempted} / {total}</strong></div><div><span>Time spent</span><strong>{timeLabel}</strong></div><div><span>Attempt speed</span><strong>{speed} questions / min</strong></div></div></section>
      <section className="result-subject-section"><div className="section-heading"><div><h2>Subject scores</h2><p>See how you did in each selected subject.</p></div><button className="button secondary" onClick={() => window.print()}>Print result</button></div>
        <div className="score-grid">{result.subjects.map(s => <div className="panel score-card" key={s.code}><strong>{s.name}</strong><span>{s.score}%</span><small>{s.correct} of {s.total} correct</small></div>)}</div>
      </section><button className="button primary result-correction-cta" onClick={() => setView('CORRECTIONS')}>Review corrections <Icon name="arrow" size={17}/></button>
    </> : <>
      <div className="section-heading"><div><h2>Corrections</h2><p>Open a question to see your answer, the correct answer and any explanation.</p></div><select aria-label="Filter corrections" value={filter} onChange={e => setFilter(e.target.value)}><option value="ALL">All answers</option><option value="CORRECT">Correct</option><option value="OTHER">Incorrect / unanswered</option></select></div>
      <div className="review-list">{review.map(r => <details className="panel review-item" key={r.questionId}><summary><span className={'review-badge ' + (r.isCorrect ? 'correct' : 'incorrect')}><Icon name={r.isCorrect ? 'check' : 'close'} size={16}/></span><span><small>{r.subject} · Question {r.position}</small><strong>{r.stem}</strong></span><Icon name="down" size={18}/></summary>
        <div className="review-content">{r.imageUrl && <img className="question-image" src={r.imageUrl} alt="Question illustration"/>}<p>Your answer <b>{r.yourAnswer || 'Unanswered'}</b></p><p>Correct answer <b>{r.correctAnswer || '—'}</b></p>{feedbackLanguage === 'HA' && r.explanation && <p>{r.explanation}</p>}</div>
      </details>)}</div>
    </>}
    <button className="button secondary" onClick={() => navigate('results')}>Back to results history</button>
  </div>;
}
