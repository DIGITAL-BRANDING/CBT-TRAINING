import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { BrandMark, Icon } from './visuals';
import { SiteFooter } from './SiteFooter';
import { AREA_DETAILS, type PracticePreset, type StudyArea } from './study-areas';
import { ServiceHighlights } from './ResultServices';
import { BoardLogo } from './BoardArtwork';
import { isResultBoard } from './result-services';
import { usePortalContent } from './PortalProvider';
import { portalExams, type PortalExam } from './portal-content';
import { ThemeSwitcher } from './ThemeSwitcher';
import { NewsHighlights } from './learning/PublicNews';
import './landing.css';
import './learning/learning.css';

type LandingProps = {
  signedIn: boolean;
  onStart: () => void;
  onSignIn: () => void;
  onWorkspace: () => void;
  onExam: (code: string) => void;
  onPractice: (code: string, preset: PracticePreset | null) => void;
};

const sectionIds = ['exam-boards', 'study-areas', 'popular-subjects', 'how-it-works', 'offline-study'];
function goToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
}
function sectionClick(e: MouseEvent<HTMLAnchorElement>, id: string) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault(); goToSection(id);
}
function goHome(e: MouseEvent<HTMLAnchorElement>) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
}
function LandingBrand() {
  const { settings } = usePortalContent();
  return <a className="landing-brand" href="#/" aria-label={settings.siteName + ' home'} onClick={goHome}>
    <BrandMark size={35}/><span><strong>{settings.siteName}</strong></span>
  </a>;
}

const boards = [
  { code: 'WAEC', tag: 'SSCE', title: 'WAEC', description: 'West African school certificate', icon: 'book', tone: 'rose' },
  { code: 'NECO', tag: 'SSCE', title: 'NECO', description: 'National school certificate', icon: 'layers', tone: 'mint' },
  { code: 'JAMB', tag: 'UTME', title: 'JAMB', description: 'University entrance practice', icon: 'target', tone: 'violet' },
  { code: 'CBT', tag: 'TIMED', title: 'CBT practice', description: 'Timed questions and reviews', icon: 'clock', tone: 'sky' },
];
const areas: StudyArea[] = ['SCIENCE', 'ARTS', 'COMMERCE', 'TECHNICAL', 'VOCATIONAL'];
function Header({ signedIn, onStart, onSignIn, onWorkspace, onExam }: Omit<LandingProps, 'onPractice'>) {
  const { landing, exams } = usePortalContent();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [levelsOpen, setLevelsOpen] = useState(false);
  const levelsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function outside(e: PointerEvent) { if (!levelsRef.current?.contains(e.target as Node)) setLevelsOpen(false); }
    function escape(e: KeyboardEvent) { if (e.key === 'Escape') { setLevelsOpen(false); setMobileOpen(false); } }
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, []);
  const close = () => { setLevelsOpen(false); setMobileOpen(false); };
  return <>
    <div className="landing-announcement"><div className="landing-wide announcement-inner">
      <div><strong>{landing.announcement}</strong><span>{landing.announcementDetail}</span></div>
      <a href="#study-areas" onClick={e => { close(); sectionClick(e, 'study-areas'); }}>Explore areas <Icon name="arrow" size={15}/></a>
    </div></div>
    <header className="landing-header"><div className="landing-wide landing-nav-wrap">
      <LandingBrand/>
      <nav className={'landing-nav ' + (mobileOpen ? 'expanded' : '')} aria-label="Main navigation">
        <a className="nav-current" href="#/" onClick={e => { close(); goHome(e); }}>Home</a>
        <div className="nav-dropdown" ref={levelsRef}>
          <button className={levelsOpen ? 'nav-open' : ''} aria-expanded={levelsOpen} aria-controls="olevel-menu" onClick={() => setLevelsOpen(!levelsOpen)}>O-Level <Icon name="down" size={14}/></button>
          {levelsOpen && <div className="nav-dropdown-menu" id="olevel-menu">
            {(['WAEC', 'NECO'] as const).map(code => <button key={code} onClick={() => { close(); onExam(code); }}><strong>{code}</strong><small>{exams[code]}</small></button>)}
          </div>}
        </div>
        <button onClick={() => { close(); onExam('JAMB'); }}>JAMB</button>
        <a href="#/practice" onClick={close}>Practice</a>
        <a href="#/bank" onClick={close}>Question bank</a>
        <a href="#/news" onClick={close}>News</a>
        <a href="#/downloads" onClick={close}>Downloads</a>
        <div className="landing-mobile-actions">
          <ThemeSwitcher compact/>
          {!signedIn && <button onClick={() => { close(); onSignIn(); }}>Sign in</button>}
          <button className="landing-solid" onClick={() => { close(); signedIn ? onWorkspace() : onStart(); }}>{signedIn ? 'Workspace' : 'Get started'}</button>
        </div>
      </nav>
      <div className="landing-nav-actions">
        <ThemeSwitcher compact/>
        {!signedIn && <button className="landing-outline" onClick={onSignIn}>Sign in</button>}
        <button className="landing-solid" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Workspace' : 'Get started'}</button>
      </div>
      <button className="landing-menu-toggle" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileOpen} onClick={() => { setMobileOpen(!mobileOpen); setLevelsOpen(false); }}>
        <Icon name={mobileOpen ? 'close' : 'menu'}/>
      </button>
    </div></header>
  </>;
}

export default function Landing(props: LandingProps) {
  const { signedIn, onStart, onSignIn, onWorkspace, onExam, onPractice } = props;
  const { landing, exams, popular: directory, settings } = usePortalContent();
  const displayedPopular = portalExams.filter(board => directory[board].length).map(board => ({ board, subjects: directory[board] }));
  const [areaBoard, setAreaBoard] = useState('WAEC');
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (sectionIds.includes(id)) goToSection(id);
  }, []);
  const openBoard = (code: string) => code === 'CBT' ? onPractice('JAMB', null) : onExam(code);
  return <div className="landing">
    <a className="skip-link" href="#landing-main" onClick={e => { e.preventDefault(); document.getElementById('landing-main')?.focus(); }}>Skip to content</a>
    <Header signedIn={signedIn} onStart={onStart} onSignIn={onSignIn} onWorkspace={onWorkspace} onExam={onExam}/>
    <main id="landing-main" tabIndex={-1}>
      <section className="landing-hero"><div className="landing-wide landing-hero-grid">
        <div className="landing-hero-copy">
          <span className="landing-kicker">{settings.siteName.toUpperCase()}</span>
          <h1>{landing.headline}</h1>
          <p>{landing.description}</p>
          <div className="landing-hero-actions">
            <button className="landing-solid" onClick={() => onPractice('JAMB', null)}>Start practising <Icon name="arrow" size={17}/></button>
            {landing.showHowItWorks && <a className="landing-outline" href="#how-it-works" onClick={e => sectionClick(e, 'how-it-works')}>How it works</a>}
          </div>
        </div>
        <div className="board-picker" id="exam-boards">
          <div className="board-picker-label">O-LEVEL</div>
          <div className="board-picker-grid">{boards.slice(0, 2).map(board => <BoardTile key={board.code} board={board} description={exams[board.code as PortalExam]} onClick={() => openBoard(board.code)}/>)}</div>
          <div className="board-picker-label second-label">JAMB & CBT</div>
          <div className="board-picker-grid">{boards.slice(2).map(board => <BoardTile key={board.code} board={board} description={board.code === 'JAMB' ? exams.JAMB : board.description} onClick={() => openBoard(board.code)}/>)}</div>
          <ServiceHighlights/>
        </div>
      </div></section>
      <div className="study-strip"><div className="landing-wide study-strip-inner">
        <div><span className="strip-label">STUDY AREAS</span><strong>Science · Arts · Commerce · Technical · Vocational</strong></div>
        <a href="#study-areas" onClick={e => sectionClick(e, 'study-areas')}>Explore areas <Icon name="arrow" size={16}/></a>
      </div></div>
      <section id="study-areas" className="landing-section areas-section"><div className="landing-wide">
        <div className="section-heading-row">
          <div><span className="landing-kicker">WAEC & NECO</span><h2>Study by subject area</h2><p>Choose your board and the area you want to practise.</p></div>
          <div className="board-switch" role="group" aria-label="Choose board">{['WAEC', 'NECO'].map(board =>
            <button key={board} aria-pressed={areaBoard === board} className={areaBoard === board ? 'selected' : ''} onClick={() => setAreaBoard(board)}>{board}</button>)}</div>
        </div>
        <div className="landing-area-grid">{areas.map(area => {
          const detail = AREA_DETAILS[area];
          return <button className="landing-area-card" key={area} onClick={() => onPractice(areaBoard, { area })}>
            <span className="landing-area-icon"><Icon name={detail.icon} size={22}/></span>
            <strong>{detail.title}</strong><small>{detail.description}</small>
            <span className="area-card-arrow"><Icon name="arrow" size={16}/></span>
          </button>;
        })}</div>
      </div></section>
      <section id="learning-centre" className="landing-section"><div className="landing-wide">
        <div className="section-heading-row"><div><span className="landing-kicker">STUDENT LEARNING CENTRE</span><h2>More than exam practice</h2><p>Teachers, books, help with school tasks and education news in one place.</p></div></div>
        <div className="landing-area-grid">{[
          { href: '#/help', icon: 'help', title: 'Student help desk', text: 'Result checking and applications' },
          { href: '#/teachers', icon: 'user', title: 'Teachers', text: 'Extra lessons, or apply to teach' },
          { href: '#/library', icon: 'book', title: 'Books & novels', text: 'Read in your account' },
          { href: '#/news', icon: 'flag', title: 'Education news', text: 'Exams, admission and scholarships' },
        ].map(item => <a className="landing-area-card" key={item.href} href={item.href}>
          <span className="landing-area-icon"><Icon name={item.icon} size={22}/></span><strong>{item.title}</strong><small>{item.text}</small>
          <span className="area-card-arrow"><Icon name="arrow" size={16}/></span>
        </a>)}</div>
      </div></section>
      <NewsHighlights/>
      {landing.showPopular && <section id="popular-subjects" className="landing-section popular-section"><div className="landing-wide">
        <div className="section-heading-row"><div><span className="landing-kicker">SUBJECT DIRECTORY</span><h2>Popular subjects</h2><p>Pick a subject to open its practice setup.</p></div></div>
        <div className="popular-grid">{displayedPopular.map(group => <article className="popular-card" key={group.board}>
          <div className="popular-card-heading"><span className="popular-board-icon">{isResultBoard(group.board) ? <BoardLogo board={group.board}/> : <Icon name="book" size={20}/>}</span>
            <h3>{group.board}</h3></div>
          <ul>{group.subjects.map(subject => <li key={subject.code}>
            <button onClick={() => onPractice(group.board, { subject: subject.code, ...(group.board === 'JAMB' ? {} : { area: subject.area }) })}>{subject.name}<Icon name="chevron" size={14}/></button>
          </li>)}</ul>
          <button className="popular-all" onClick={() => onExam(group.board)}>Explore {group.board} subjects <Icon name="arrow" size={15}/></button>
        </article>)}</div>
      </div></section>}
      {landing.showHowItWorks && <section id="how-it-works" className="landing-section steps-section"><div className="landing-wide">
        <div className="section-heading-row"><div><span className="landing-kicker">HOW IT WORKS</span><h2>From practice to progress</h2></div></div>
        <div className="landing-step-grid">{[
          { icon: 'target', title: 'Choose your subjects', text: 'Pick an exam board and the subjects you want to study.' },
          { icon: 'clipboard', title: 'Practise at your pace', text: 'Answer timed questions and flag the ones you want to revisit.' },
          { icon: 'chart', title: 'Review your results', text: 'Check your scores and answers to guide your next session.' },
        ].map((step, index) => <article className="landing-step" key={step.title}>
          <div className="step-art"><Icon name={step.icon} size={23}/><span>0{index + 1}</span></div>
          <h3>{step.title}</h3><p>{step.text}</p>
        </article>)}</div>
      </div></section>}
      {landing.showOffline && <section id="offline-study" className="landing-section offline-section"><div className="landing-wide"><div className="offline-feature">
        <span className="offline-feature-icon"><Icon name="cloud" size={31}/></span>
        <div><span className="landing-kicker">OFFLINE STUDY</span><h2>Keep your session moving.</h2><p>Download a session while online. Your answers stay on your device until they sync when you reconnect.</p></div>
        <button className="landing-outline" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Open workspace' : 'Get started'} <Icon name="arrow" size={16}/></button>
      </div></div></section>}
      <section className="landing-section desktop-download-section"><div className="landing-wide desktop-download-inner">
        <div><span className="landing-kicker">WINDOWS DESKTOP</span><h2>Install Kindness One on your PC.</h2><p>Choose the installer for your Windows system. The 32-bit edition includes offline account access and CBT practice.</p></div>
        <div className="desktop-download-actions">
          <a className="landing-solid" href="/downloads/Kindness-One-Windows-x86-Setup.exe" download><Icon name="download" size={17}/> Windows 32-bit</a>
          <a className="landing-outline" href="/downloads/Kindness-One-Windows-x64-Setup.exe" download><Icon name="download" size={17}/> Windows 64-bit</a>
          <a className="desktop-requirements" href="#/downloads">Requirements &amp; details <Icon name="arrow" size={15}/></a>
        </div>
      </div></section>
    </main>
    <SiteFooter onExam={onExam} onSection={goToSection}/>
  </div>;
}

function BoardTile({ board, description, onClick }: { board: typeof boards[number]; description: string; onClick: () => void }) {
  return <button className={'board-tile ' + board.tone} onClick={onClick}>
    <span className="board-tile-icon">{isResultBoard(board.code) ? <BoardLogo board={board.code}/> : <Icon name={board.icon} size={24}/>}</span>
    <span className="board-tile-copy"><span><strong>{board.title}</strong><small>{board.tag}</small></span><em>{description}</em></span>
    <Icon name="chevron" className="board-tile-arrow" size={16}/>
  </button>;
}
