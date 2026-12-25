import { useMemo, useState } from 'react';
import { api } from './api';
import { navigate } from './pages';
import type { AuthState } from './types';
import { Icon } from './visuals';
import { usePortalContent } from './PortalProvider';
import { day, label, naira, SignInPrompt, Status, useResource } from './learning/shared';
import { TeacherForm, type Profile as TeacherProfileForm } from './learning/TeachersPage';
import './role-dashboards.css';

type TeacherProfile = TeacherProfileForm;
type Lesson = { id: string; subject: string; message: string; lessons: number; mode: string; totalKobo: number; commissionKobo: number; status: string; createdAt: string; studentName: string; contactPhone: string | null };
type Lessons = { asStudent: Lesson[]; asTeacher: Lesson[] };
type Wallet = { balanceKobo: number; accounts: Array<{ account_number?: string; accountNumber?: string; bank_name?: string; bankName?: string }> };
type Order = { id: string; kind: string; status: string; createdAt: string; details: Record<string, unknown> };

function QuickLink({ href, icon, title, text }: { href: string; icon: string; title: string; text: string }) {
  return <a className="role-quick-link" href={href}><span className="role-quick-icon"><Icon name={icon} size={21}/></span><span><strong>{title}</strong><small>{text}</small></span><Icon name="chevron" size={17}/></a>;
}

function Metric({ icon, value, label: text, tone = '' }: { icon: string; value: string | number; label: string; tone?: string }) {
  return <div className="role-metric"><span className={'role-metric-icon ' + tone}><Icon name={icon} size={20}/></span><span><strong>{value}</strong><small>{text}</small></span></div>;
}

function TeacherRequests({ lessons }: { lessons: Lesson[] }) {
  if (!lessons.length) return <div className="panel role-empty"><Icon name="users" size={22}/><div><strong>No lesson requests yet</strong><p>When students request your help, their requests will appear here.</p></div></div>;
  return <div className="role-request-list">{lessons.slice(0, 5).map(lesson => <article className="panel role-request" key={lesson.id}>
    <div><span className="eyebrow">{label(lesson.status)}</span><h3>{lesson.subject} · {lesson.studentName}</h3><p>{day(lesson.createdAt)} · {lesson.lessons} lesson(s) · {naira(lesson.totalKobo)}</p><small>{lesson.message}</small></div>
    <a className="text-button" href="#/teachers">Manage <Icon name="arrow" size={15}/></a>
  </article>)}</div>;
}

function TeacherAssessment({ profile, onAssessment }: { profile: TeacherProfile; onAssessment?: (subject: string) => void }) {
  const [subject, setSubject] = useState(profile.subjects[0] || '');
  if (!profile.subjects.length) return null;
  return <section className="role-section teacher-assessment"><div className="role-heading"><div><span className="eyebrow">TEACHER READINESS</span><h2>Take your subject assessment</h2><p>Choose one of your subjects or courses. We will open a timed CBT practice set so you can demonstrate your strength before your profile is reviewed.</p></div></div><div className="assessment-actions"><select value={subject} onChange={e => setSubject(e.target.value)} aria-label="Assessment subject">{profile.subjects.map(item => <option key={item}>{item}</option>)}</select><button className="button primary" disabled={!subject || !onAssessment} onClick={() => onAssessment?.(subject)}>Start assessment <Icon name="arrow" size={16}/></button></div><small className="control-help">Assessment questions come from the published question bank. You can retry a different subject from your dashboard.</small></section>;
}

export function TeacherDashboard({ auth, onAuth, onAssessment }: { auth: AuthState | null; onAuth: () => void; onAssessment?: (subject: string) => void }) {
  const profile = useResource<{ profile: TeacherProfile | null }>(auth ? '/teachers/me' : null, auth?.token);
  const lessons = useResource<Lessons>(auth ? '/teachers/lessons' : null, auth?.token);
  const teacherLessons = lessons.data?.asTeacher || [];
  const pending = teacherLessons.filter(item => item.status === 'REQUESTED').length;
  const active = teacherLessons.filter(item => ['ACCEPTED', 'PAID', 'DISPUTED'].includes(item.status)).length;
  const earned = useMemo(() => teacherLessons.filter(item => item.status === 'COMPLETED').reduce((sum, item) => sum + item.totalKobo - item.commissionKobo, 0), [teacherLessons]);
  if (!auth) return <div className="content-page role-dashboard"><TitleBlock eyebrow="TEACHER WORKSPACE" title="Teacher dashboard" text="Sign in to manage your teaching profile and students."/><SignInPrompt onAuth={onAuth}>Sign in to open your teacher dashboard.</SignInPrompt></div>;
  if (auth.user.role !== 'TEACHER') return <div className="content-page role-dashboard"><TitleBlock eyebrow="TEACHER WORKSPACE" title="Teacher dashboard" text="This workspace is available to teacher accounts."/><div className="panel role-empty"><Icon name="lock" size={22}/><div><strong>Teacher account required</strong><p>Choose Teacher when creating an account to manage lessons and students.</p></div></div></div>;
  return <div className="content-page role-dashboard">
    <TitleBlock eyebrow="TEACHER WORKSPACE" title="Your teaching dashboard" text="Connect with students, manage lesson requests and grow your teaching practice."/>
    <Status error={profile.error || lessons.error}/>
    <section className="role-hero"><div><span className="hero-tag"><Icon name="user" size={14}/> TEACH WITH KINDNESS ONE</span><h2>{profile.data?.profile?.headline || 'Build your teaching profile'}</h2><p>{profile.data?.profile ? 'Students can find you once your profile is reviewed and approved.' : 'Complete your educational profile so students can discover your subjects, experience and lesson format.'}</p></div><button className="button hero-button" onClick={() => navigate('teachers')}>{profile.data?.profile ? 'Manage profile' : 'Open teaching centre'} <Icon name="arrow" size={16}/></button></section>
    {!profile.data?.profile && <section className="role-section"><div className="role-heading"><div><span className="eyebrow">FIRST STEP</span><h2>Complete your teacher profile</h2><p>Add your teaching identity, educational field, subjects, contact details and lesson hours. Your application stays private until it is reviewed.</p></div></div><TeacherForm profile={null} token={auth.token} reload={profile.reload}/></section>}
    {profile.data?.profile && <TeacherAssessment profile={profile.data.profile} onAssessment={onAssessment}/>}
    {profile.data?.profile?.status && <div className="role-status"><span>Profile status: <strong>{label(profile.data.profile.status)}</strong></span>{profile.data.profile.adminNote && <small>{profile.data.profile.adminNote}</small>}{!profile.data.profile.documentId && <small>Upload an ID or certificate before approval.</small>}</div>}
    <div className="role-metrics"><Metric icon="clipboard" value={pending} label="New requests" tone="violet"/><Metric icon="clock" value={active} label="Active lessons" tone="mint"/><Metric icon="chart" value={naira(earned)} label="Completed earnings" tone="peach"/></div>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">STUDENT CONNECTIONS</span><h2>Lesson requests</h2><p>Review requests, accept suitable students and follow each lesson to completion.</p></div><a className="text-button" href="#/teachers">Open teaching centre <Icon name="arrow" size={16}/></a></div><TeacherRequests lessons={teacherLessons}/></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">TEACHER SERVICES</span><h2>Use the full Kindness One platform</h2><p>Teachers can also practise, buy exam pins, request JAMB services and use VTU.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/practice" icon="clipboard" title="Exam practice" text="Prepare by board, subject and year"/><QuickLink href="#/pins" icon="clipboard" title="Buy exam PINs" text="WAEC, NECO, NABTEB & NBAIS"/><QuickLink href="#/services/jamb" icon="briefcase" title="JAMB services" text="Candidate services and requests"/><QuickLink href="#/vtu" icon="layers" title="VTU services" text="Airtime and data"/><QuickLink href="#/wallet" icon="briefcase" title="Teacher wallet" text="View earnings and fund your account"/><QuickLink href="#/orders" icon="chart" title="Service orders" text="Track purchases and requests"/>
    </div></section>
  </div>;
}

export function AgentDashboard({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const wallet = useResource<Wallet>(auth ? '/wallet' : null, auth?.token);
  const orders = useResource<Order[]>(auth ? '/student-services/orders' : null, auth?.token);
  if (!auth) return <div className="content-page role-dashboard"><TitleBlock eyebrow="BUSINESS WORKSPACE" title="Agent dashboard" text="Sign in to manage your reseller services and wallet."/><SignInPrompt onAuth={onAuth}>Sign in to open your business dashboard.</SignInPrompt></div>;
  if (auth.user.role !== 'AGENT') return <div className="content-page role-dashboard"><TitleBlock eyebrow="BUSINESS WORKSPACE" title="Agent dashboard" text="This workspace is available to business owner and reseller accounts."/><div className="panel role-empty"><Icon name="lock" size={22}/><div><strong>Business account required</strong><p>Choose Business owner / Reseller when creating an account to use this workspace.</p></div></div></div>;
  const pending = orders.data?.filter(item => ['PENDING', 'PROCESSING', 'REVIEW'].includes(item.status)).length || 0;
  return <div className="content-page role-dashboard">
    <TitleBlock eyebrow="BUSINESS OWNER / RESELLER" title="Your business dashboard" text="Manage your wallet, order exam services and serve your customers from one workspace."/>
    <Status error={wallet.error || orders.error}/>
    <section className="role-hero agent"><div><span className="hero-tag"><Icon name="briefcase" size={14}/> RESELLER WORKSPACE</span><h2>Sell and manage essential student services.</h2><p>Fund your wallet, purchase exam tokens and place JAMB or VTU requests. More reseller tools can be added as your business grows.</p></div><button className="button hero-button" onClick={() => navigate('wallet')}>Open wallet <Icon name="arrow" size={16}/></button></section>
    <div className="role-metrics"><Metric icon="briefcase" value={wallet.data ? naira(wallet.data.balanceKobo) : '₦0.00'} label="Available balance" tone="violet"/><Metric icon="clipboard" value={orders.data?.length || 0} label="Total orders" tone="mint"/><Metric icon="clock" value={pending} label="Orders in progress" tone="peach"/></div>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">BUSINESS SERVICES</span><h2>Start a service</h2><p>Choose what you want to sell or request for a customer.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/pins" icon="clipboard" title="Exam PINs" text="Buy WAEC, NECO, NABTEB & NBAIS tokens"/><QuickLink href="#/services/check" icon="search" title="Result checking" text="Open supported result portals"/><QuickLink href="#/services/jamb" icon="briefcase" title="JAMB services" text="Submit candidate service requests"/><QuickLink href="#/vtu" icon="layers" title="VTU services" text="Airtime and data orders"/><QuickLink href="#/wallet" icon="briefcase" title="Fund wallet" text="Use your KatPay account numbers"/><QuickLink href="#/orders" icon="chart" title="Order history" text="Track fulfilment and provider status"/>
    </div></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">COMMERCE NOTE</span><h2>Built for responsible reselling</h2><p>Keep customer information private, confirm the correct exam board and review every provider status before delivering a service.</p></div></div></section>
  </div>;
}

function TitleBlock({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{text}</p></div>;
}
