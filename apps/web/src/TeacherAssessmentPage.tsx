import { useEffect, useState, type FormEvent } from 'react';
import { api, messageOf } from './api';
import type { AuthState } from './types';
import { Icon } from './visuals';
import { day, label, SignInPrompt, Status, Title, useResource } from './learning/shared';
import type { Profile } from './learning/TeachersPage';

type Assessment = {
  id: string;
  subject: string;
  level: string;
  topic: string;
  learningGoals: string;
  lessonPlan: string;
  evaluationPlan: string;
  inclusionPlan: string;
  status: 'PENDING' | 'APPROVED' | 'REVISION_REQUIRED';
  adminNote: string | null;
  createdAt: string;
};

const blank = { topic: '', learningGoals: '', lessonPlan: '', evaluationPlan: '', inclusionPlan: '' };

export function TeacherAssessmentPage({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const profile = useResource<{ profile: Profile | null }>(auth ? '/teachers/me' : null, auth?.token);
  const assessments = useResource<Assessment[]>(auth ? '/teachers/assessments' : null, auth?.token);
  const [subject, setSubject] = useState('');
  const [level, setLevel] = useState('');
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const current = profile.data?.profile;
    if (!current) return;
    setSubject(current.subjects[0] || '');
    setLevel(current.levels[0] || '');
  }, [profile.data]);

  if (!auth) return <div className="content-page role-dashboard"><Title eyebrow="TEACHER READINESS" title="Teaching demonstration assessment">Show how you would teach a topic in your subject.</Title><SignInPrompt onAuth={onAuth}>Sign in with a teacher account to complete your assessment.</SignInPrompt></div>;
  if (auth.user.role !== 'TEACHER') return <div className="content-page role-dashboard"><Title eyebrow="TEACHER READINESS" title="Teaching demonstration assessment">This assessment is for teacher accounts.</Title><div className="panel role-empty"><Icon name="lock" size={22}/><div><strong>Teacher account required</strong><p>Sign in with a teacher account to continue.</p></div></div></div>;

  const teacher = profile.data?.profile;
  const latest = assessments.data?.[0];
  const waiting = latest?.status === 'PENDING';

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      await api('/teachers/assessments', { token: auth!.token, method: 'POST', body: { subject, level, ...form } });
      setMessage('Your teaching demonstration has been sent to the review team.');
      setForm(blank);
      await assessments.reload();
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  return <div className="content-page role-dashboard teacher-assessment-page">
    <Title eyebrow="TEACHER READINESS" title="Teaching demonstration assessment">Share a short teaching plan based on your own subject and level. Our team reviews it separately from student exam practice.</Title>
    <section className="panel teacher-assessment-intro"><span className="role-quick-icon"><Icon name="book" size={22}/></span><div><strong>This is a teacher-specific assessment</strong><p>It uses your teaching subject, class level and lesson plan. It does not use questions from the student CBT bank.</p></div></section>
    <Status message={message} error={error || profile.error || assessments.error}/>

    {!teacher ? <section className="panel role-empty"><Icon name="user" size={22}/><div><strong>Complete your teacher profile first</strong><p>Your subjects and teaching levels will shape this assessment.</p><a className="text-button" href="#/teachers">Open teacher profile <Icon name="arrow" size={15}/></a></div></section> : <>
      {latest && <section className="panel teacher-assessment-status">
        <div><span className="eyebrow">LATEST SUBMISSION</span><h2>{latest.subject} · {latest.level}</h2><p>{latest.topic} · sent {day(latest.createdAt)}</p></div>
        <span className={'teacher-assessment-pill ' + latest.status.toLowerCase()}>{label(latest.status)}</span>
        {latest.adminNote && <p className="teacher-assessment-note"><strong>Review feedback:</strong> {latest.adminNote}</p>}
      </section>}

      {waiting ? <div className="panel role-empty"><Icon name="clock" size={22}/><div><strong>Your demonstration is being reviewed</strong><p>You can submit another one after the review team responds.</p></div></div> : <form className="panel commerce-form teacher-assessment-form" onSubmit={event => { void submit(event); }}>
        <div><span className="eyebrow">YOUR TEACHING DEMONSTRATION</span><h2>Prepare one lesson</h2><p>Choose a subject and a level from your profile, then explain how you would teach one topic.</p></div>
        <div className="field-row"><label className="control-field">Subject or course<select required value={subject} onChange={event => setSubject(event.target.value)}>{teacher.subjects.map(item => <option key={item}>{item}</option>)}</select></label>
          <label className="control-field">Teaching level<select required value={level} onChange={event => setLevel(event.target.value)}>{teacher.levels.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></label></div>
        <label className="control-field">Topic<input required minLength={3} maxLength={120} value={form.topic} onChange={event => setForm(old => ({ ...old, topic: event.target.value }))} placeholder="For example: balancing chemical equations"/></label>
        <label className="control-field">What should learners understand by the end?<textarea required minLength={20} maxLength={1500} rows={3} value={form.learningGoals} onChange={event => setForm(old => ({ ...old, learningGoals: event.target.value }))}/></label>
        <label className="control-field">How will you teach the topic?<textarea required minLength={80} maxLength={4000} rows={6} value={form.lessonPlan} onChange={event => setForm(old => ({ ...old, lessonPlan: event.target.value }))} placeholder="Describe your explanation, examples, materials and lesson steps."/></label>
        <label className="control-field">How will you check that learners understood?<textarea required minLength={30} maxLength={2000} rows={4} value={form.evaluationPlan} onChange={event => setForm(old => ({ ...old, evaluationPlan: event.target.value }))}/></label>
        <label className="control-field">How will you support learners who need a different approach?<textarea required minLength={30} maxLength={1500} rows={4} value={form.inclusionPlan} onChange={event => setForm(old => ({ ...old, inclusionPlan: event.target.value }))}/></label>
        <button className="button primary" disabled={busy || !subject || !level}>{busy ? 'Sending for review…' : 'Submit teaching demonstration'} <Icon name="arrow" size={16}/></button>
      </form>}
    </>}
  </div>;
}
