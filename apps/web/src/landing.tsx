import { useEffect, useState } from 'react';
import { detail } from './pages';
import { BrandMark, Icon } from './visuals';
import './landing.css';

type LandingProps = {
  signedIn: boolean;
  onStart: () => void;
  onSignIn: () => void;
  onWorkspace: () => void;
  onExam: (code: string) => void;
};

const sections = [
  { id: 'exam-boards', label: 'Exam boards' },
  { id: 'how-it-works', label: 'How it works' },
  { id: 'offline-study', label: 'Offline study' }
];
function goToSection(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
}

function LandingBrand() {
  return <a className="landing-brand" href="#/" aria-label="Kindness CBT home" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
    <BrandMark size={43}/><span><strong>Kindness</strong><small>CBT</small></span>
  </a>;
}
function PracticeIllustration() {
  return <div className="landing-visual" aria-hidden="true">
    <div className="visual-orbit orbit-one"/><div className="visual-orbit orbit-two"/>
    <span className="visual-star star-one"><Icon name="spark" size={22}/></span>
    <span className="visual-star star-two"><Icon name="spark" size={16}/></span>
    <div className="preview-back back-one"/><div className="preview-back back-two"/>
    <div className="preview-card">
      <div className="preview-toolbar"><span className="preview-dots"><i/><i/><i/></span><span>Practice preview</span><Icon name="clipboard" size={16}/></div>
      <div className="preview-body">
        <div className="preview-progress-label"><span>Mathematics</span><strong>3 of 10</strong></div>
        <div className="preview-progress"><i/></div>
        <p className="preview-question">Solve for x in 2x + 3 = 11.</p>
        <div className="preview-options">
          {['2', '3', '4', '5'].map((n, i) => <div key={n} className={'preview-option ' + (i === 2 ? 'right' : '')}>
            <b>{String.fromCharCode(65 + i)}</b><span>{n}</span>{i === 2 && <Icon name="check" size={17}/>}
          </div>)}
        </div>
      </div>
    </div>
    <div className="visual-badge saved-badge"><span><Icon name="cloud" size={20}/></span><div><strong>Answer saved</strong><small>Ready to sync</small></div></div>
    <div className="visual-badge checked-badge"><span><Icon name="check" size={17}/></span><strong>Correct answer</strong></div>
  </div>;
}
export default function Landing({ signedIn, onStart, onSignIn, onWorkspace, onExam }: LandingProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (sections.some(section => section.id === id)) goToSection(id);
  }, []);
  function go(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    e.preventDefault(); setMenuOpen(false); goToSection(id);
  }
  return <div className="landing">
    <a className="skip-link" href="#landing-main" onClick={e => { e.preventDefault(); document.getElementById('landing-main')?.focus(); }}>Skip to content</a>
    <header className="landing-header">
      <div className="landing-nav-wrap">
        <LandingBrand/>
        <nav className={'landing-nav ' + (menuOpen ? 'expanded' : '')} aria-label="Landing navigation">
          {sections.map(s => <a key={s.id} href={'#' + s.id} onClick={e => go(e, s.id)}>{s.label}</a>)}
          <div className="landing-mobile-actions">
            {!signedIn && <button className="landing-link-button" onClick={() => { setMenuOpen(false); onSignIn(); }}>Sign in</button>}
            <button className="button primary" onClick={() => { setMenuOpen(false); signedIn ? onWorkspace() : onStart(); }}>{signedIn ? 'Open workspace' : 'Get started'} <Icon name="arrow" size={17}/></button>
          </div>
        </nav>
        <div className="landing-nav-actions">
          {!signedIn && <button className="landing-link-button" onClick={onSignIn}>Sign in</button>}
          <button className="button primary" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Open workspace' : 'Get started'} <Icon name="arrow" size={17}/></button>
        </div>
        <button className="landing-menu-toggle icon-button" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? 'close' : 'menu'}/></button>
      </div>
    </header>
    <main id="landing-main" tabIndex={-1}>
      <section className="landing-hero landing-container">
        <div className="landing-hero-copy">
          <span className="landing-eyebrow"><Icon name="spark" size={15}/> EXAM PREPARATION PLATFORM</span>
          <h1>Practice smarter.<br/><span>Feel exam-ready.</span></h1>
          <p>Prepare for JAMB, WAEC and NECO with focused practice, timed sessions and answer reviews. Keep studying even when your connection drops.</p>
          <div className="landing-hero-actions">
            <button className="button primary landing-primary" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Open workspace' : 'Start practising'} <Icon name="arrow" size={19}/></button>
            <a className="landing-secondary" href="#exam-boards" onClick={e => go(e, 'exam-boards')}>Explore exams <Icon name="chevron" size={17}/></a>
          </div>
          <div className="landing-benefits">
            <span><Icon name="clock" size={17}/> Timed practice</span>
            <span><Icon name="cloud" size={17}/> Offline queue</span>
            <span><Icon name="chart" size={17}/> Progress tracking</span>
          </div>
        </div>
        <PracticeIllustration/>
      </section>
      <section id="exam-boards" className="landing-section board-section">
        <div className="landing-container">
          <div className="landing-section-heading"><span className="landing-kicker">EXAM BOARDS</span><h2>Choose your exam pathway</h2><p>Set up a practice session for the exam you’re preparing for.</p></div>
          <div className="landing-board-grid">
            {['JAMB', 'WAEC', 'NECO'].map(code => {
              const board = detail(code);
              return <button className={'landing-board-card ' + board.tone} key={code} onClick={() => onExam(code)}>
                <span className="board-illustration"><Icon name={board.icon} size={29}/></span>
                <span className="board-copy"><strong>{board.title}</strong><small>{board.subtitle}</small></span>
                <span className="board-arrow"><Icon name="arrow" size={18}/></span>
              </button>;
            })}
          </div>
        </div>
      </section>
      <section id="how-it-works" className="landing-section steps-section">
        <div className="landing-container">
          <div className="landing-section-heading"><span className="landing-kicker">HOW IT WORKS</span><h2>From practice to progress</h2><p>Everything you need for a focused study session.</p></div>
          <div className="landing-step-grid">
            {[
              { icon: 'target', title: 'Choose a session', text: 'Pick your exam board, subjects and practice mode.' },
              { icon: 'clipboard', title: 'Answer at your pace', text: 'Work through questions, flag tricky ones and keep an eye on the timer.' },
              { icon: 'chart', title: 'Review your results', text: 'See your score and revisit answers to guide your next session.' }
            ].map((step, index) => <article className="landing-step" key={step.title}>
              <div className="step-art"><Icon name={step.icon} size={25}/><span>0{index + 1}</span></div>
              <h3>{step.title}</h3><p>{step.text}</p>
            </article>)}
          </div>
        </div>
      </section>
      <section id="offline-study" className="landing-section offline-section">
        <div className="landing-container"><div className="offline-feature">
          <div><span className="landing-kicker">OFFLINE STUDY</span><h2>Keep your session moving.</h2><p>Once a session is downloaded, your answers are saved on your device. The queue syncs when you reconnect and reopen the app.</p></div>
          <span className="offline-feature-icon"><Icon name="cloud" size={62}/></span>
        </div></div>
      </section>
      <section className="landing-section landing-final">
        <div className="landing-container"><div className="landing-cta"><div><h2>Ready to begin?</h2><p>Choose a session and build your confidence, one question at a time.</p></div>
          <button className="button landing-cta-button" onClick={signedIn ? onWorkspace : onStart}>{signedIn ? 'Open workspace' : 'Get started'} <Icon name="arrow" size={18}/></button>
        </div></div>
      </section>
    </main>
    <footer className="landing-footer"><div className="landing-container"><LandingBrand/><span>Student exam practice workspace</span><button className="landing-link-button" onClick={signedIn ? onWorkspace : onSignIn}>{signedIn ? 'Workspace' : 'Sign in'}</button></div></footer>
  </div>;
}
