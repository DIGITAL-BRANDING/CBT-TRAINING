import { useMemo } from 'react';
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

type TeacherAssessmentSummary = { id: string; subject: string; level: string; topic: string; status: string; adminNote: string | null; createdAt: string };

export function TeacherDashboard({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  const profile = useResource<{ profile: TeacherProfile | null }>(auth ? '/teachers/me' : null, auth?.token);
  const lessons = useResource<Lessons>(auth ? '/teachers/lessons' : null, auth?.token);
  const assessments = useResource<TeacherAssessmentSummary[]>(auth ? '/teachers/assessments' : null, auth?.token);
  const teacherLessons = lessons.data?.asTeacher || [];
  const pending = teacherLessons.filter(item => item.status === 'REQUESTED').length;
  const active = teacherLessons.filter(item => ['ACCEPTED', 'PAID', 'DISPUTED'].includes(item.status)).length;
  const earned = useMemo(() => teacherLessons.filter(item => item.status === 'COMPLETED').reduce((sum, item) => sum + item.totalKobo - item.commissionKobo, 0), [teacherLessons]);
  if (!auth) return <div className="content-page role-dashboard"><TitleBlock eyebrow="TEACHER WORKSPACE" title="Teacher dashboard" text="Sign in to manage your teaching profile and students."/><SignInPrompt onAuth={onAuth}>Sign in to open your teacher dashboard.</SignInPrompt></div>;
  if (auth.user.role !== 'TEACHER') return <div className="content-page role-dashboard"><TitleBlock eyebrow="TEACHER WORKSPACE" title="Teacher dashboard" text="This workspace is available to teacher accounts."/><div className="panel role-empty"><Icon name="lock" size={22}/><div><strong>Teacher account required</strong><p>Choose Teacher when creating an account to manage lessons and students.</p></div></div></div>;
  return <div className="content-page role-dashboard">
    <TitleBlock eyebrow="TEACHER WORKSPACE" title="Your teaching dashboard" text="Connect with students, manage lesson requests and grow your teaching practice."/>
    <Status error={profile.error || lessons.error || assessments.error}/>
    <section className="role-hero"><div><span className="hero-tag"><Icon name="user" size={14}/> TEACH WITH KINDNESS ONE</span><h2>{profile.data?.profile?.headline || 'Build your teaching profile'}</h2><p>{profile.data?.profile ? 'Students can find you once your profile is reviewed and approved.' : 'Complete your educational profile so students can discover your subjects, experience and lesson format.'}</p></div><button className="button hero-button" onClick={() => navigate('teachers')}>{profile.data?.profile ? 'Manage profile' : 'Open teaching centre'} <Icon name="arrow" size={16}/></button></section>
    {!profile.data?.profile && <section className="role-section"><div className="role-heading"><div><span className="eyebrow">FIRST STEP</span><h2>Complete your teacher profile</h2><p>Add your teaching identity, educational field, subjects, contact details and lesson hours. Your application stays private until it is reviewed.</p></div></div><TeacherForm profile={null} token={auth.token} reload={profile.reload}/></section>}
    {profile.data?.profile?.status && <div className="role-status"><span>Profile status: <strong>{label(profile.data.profile.status)}</strong></span>{profile.data.profile.adminNote && <small>{profile.data.profile.adminNote}</small>}{!profile.data.profile.documentId && <small>Upload an ID or certificate before approval.</small>}</div>}
    <div className="role-metrics"><Metric icon="clipboard" value={pending} label="New requests" tone="violet"/><Metric icon="clock" value={active} label="Active lessons" tone="mint"/><Metric icon="chart" value={naira(earned)} label="Completed earnings" tone="peach"/></div>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">TEACHING WORK</span><h2>Your teaching tools</h2><p>Manage your professional profile, lesson requests and separate teaching assessment.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/teachers" icon="user" title="Teaching profile" text={profile.data?.profile ? 'Update subjects, schedule and contact details' : 'Complete your profile to be matched with learners'}/>
      <QuickLink href="#/teacher-assessment" icon="book" title="Teaching assessment" text={assessments.data?.[0] ? label(assessments.data[0].status) + ' · ' + assessments.data[0].subject : 'Submit a lesson demonstration for staff review'}/>
      <QuickLink href="#/teachers" icon="users" title="Lesson requests" text={pending + ' new · ' + active + ' active'}/>
    </div></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">STUDENT CONNECTIONS</span><h2>Lesson requests</h2><p>Review requests, accept suitable students and follow each lesson to completion.</p></div><a className="text-button" href="#/teachers">Open teaching centre <Icon name="arrow" size={16}/></a></div><TeacherRequests lessons={teacherLessons}/></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">PERSONAL SERVICES</span><h2>Services and account</h2><p>Student exam practice stays separate from your teacher assessment. Your wallet and purchases are here.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/practice" icon="clipboard" title="Personal exam practice" text="Practise by board, subject and year"/><QuickLink href="#/services" icon="layers" title="Exam and digital services" text="PINs, result checking, JAMB and VTU"/><QuickLink href="#/identity/nin" icon="user" title="NIN verification" text="NIN lookup and information services"/><QuickLink href="#/identity/bvn" icon="briefcase" title="BVN verification" text="Request a BVN verification slip"/><QuickLink href="#/wallet" icon="briefcase" title="Wallet" text="Fund your account and view lesson earnings"/><QuickLink href="#/orders" icon="chart" title="Orders" text="Track service purchases and requests"/>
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
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">SELL SERVICES</span><h2>What do you need?</h2><p>Choose a service first, then review its status under Orders.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/services" icon="layers" title="Exam and result services" text="PINs, tokens, result checking and JAMB"/><QuickLink href="#/vtu" icon="wifi" title="VTU" text="Airtime and data for your customers"/><QuickLink href="#/identity/nin" icon="user" title="NIN verification" text="NIN lookup and information services"/><QuickLink href="#/identity/bvn" icon="briefcase" title="BVN verification" text="Request a BVN verification slip"/>
    </div></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">MONEY & ACTIVITY</span><h2>Manage your account</h2><p>Fund your wallet, then follow each provider request.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/wallet" icon="briefcase" title="Wallet" text="Use your KatPay account numbers"/><QuickLink href="#/orders" icon="chart" title="Orders" text="Track service status and references"/>
    </div></section>
  </div>;
}

export function FamilyDashboard({ auth, onAuth }: { auth: AuthState | null; onAuth: () => void }) {
  if (!auth) return <div className="content-page role-dashboard"><TitleBlock eyebrow="FAMILY WORKSPACE" title="Parent and guardian dashboard" text="Find learning support and manage exam services for your family."/><SignInPrompt onAuth={onAuth}>Sign in to open your family workspace.</SignInPrompt></div>;
  if (auth.user.role !== 'GUARDIAN') return <div className="content-page role-dashboard"><TitleBlock eyebrow="FAMILY WORKSPACE" title="Parent and guardian dashboard" text="This workspace is for parent and guardian accounts."/><div className="panel role-empty"><Icon name="lock" size={22}/><div><strong>Parent or guardian account required</strong><p>Choose Parent / Guardian when creating an account to use this workspace.</p></div></div></div>;
  return <div className="content-page role-dashboard">
    <TitleBlock eyebrow="PARENT / GUARDIAN" title="Family learning dashboard" text="Find a teacher, explore study resources and manage the exam services your learner needs."/>
    <section className="role-hero family"><div><span className="hero-tag"><Icon name="users" size={14}/> FAMILY LEARNING</span><h2>Support learning in a few clear steps.</h2><p>Start with a teacher or study resource. Use the services area when you need exam tokens, result checking or JAMB support.</p></div><button className="button hero-button" onClick={() => navigate('teachers')}>Find a teacher <Icon name="arrow" size={16}/></button></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">LEARNING SUPPORT</span><h2>Help your learner study</h2><p>Choose a learning resource or speak with a teacher.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/teachers" icon="user" title="Find a teacher" text="Arrange extra lessons and exam preparation"/><QuickLink href="#/library" icon="book" title="Books and study guides" text="Browse education resources"/><QuickLink href="#/news" icon="flag" title="Education news" text="JAMB, WAEC, NECO and admissions"/><QuickLink href="#/help" icon="help" title="Student help desk" text="Get help with school services"/>
    </div></section>
    <section className="role-section"><div className="role-heading"><div><span className="eyebrow">EXAM & ACCOUNT SERVICES</span><h2>Manage exam needs</h2><p>All purchases and service requests appear in your order history.</p></div></div><div className="role-quick-grid">
      <QuickLink href="#/services" icon="layers" title="Exam services" text="Buy PINs, check results or request JAMB services"/><QuickLink href="#/identity/nin" icon="user" title="NIN verification" text="NIN lookup and information services"/><QuickLink href="#/identity/bvn" icon="briefcase" title="BVN verification" text="Request a BVN verification slip"/><QuickLink href="#/wallet" icon="briefcase" title="Wallet" text="Fund your account and pay for services"/><QuickLink href="#/orders" icon="chart" title="Orders" text="Review requests and their status"/>
    </div></section>
  </div>;
}

function TitleBlock({ eyebrow, title, text }: { eyebrow: string; title: string; text: string }) {
  return <div className="page-title"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{text}</p></div>;
}
