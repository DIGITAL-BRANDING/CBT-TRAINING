import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePwaInstall } from './pwa-install';
import { BrandMark, Icon } from './visuals';
import './footer.css';
import { usePortalContent } from './PortalProvider';

type InfoPage = 'desktop' | 'mobile' | 'help' | 'faq' | 'offline' | 'privacy' | 'guidelines';
const titles: Record<InfoPage, string> = {
  desktop: 'Install on desktop', mobile: 'Install on mobile', help: 'Help centre', faq: 'Frequently asked questions',
  offline: 'Offline study help', privacy: 'Privacy & data', guidelines: 'Usage guidelines',
};

function InfoDialog({ page, onClose }: { page: InfoPage; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { canInstall, installed, install } = usePwaInstall();
  const { settings } = usePortalContent();
  const [installMessage, setInstallMessage] = useState('');
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  async function installApp() {
    const outcome = await install();
    if (outcome === 'accepted') onClose();
    else if (outcome === 'unavailable') setInstallMessage('Use the browser instructions below to install the app.');
  }
  const content: Record<InfoPage, ReactNode> = {
    desktop: <><p>Install {settings.siteName} from a supported desktop browser to open it in its own window.</p>
      <ol><li>Open this site in Chrome or Edge.</li><li>Use the install icon in the address bar or the browser menu’s install option.</li></ol></>,
    mobile: <><p>Add {settings.siteName} to your home screen for quick access.</p>
      <ol><li>On Android, open the browser menu and choose Install app or Add to Home screen.</li><li>On iPhone or iPad, open the site in Safari, tap Share and choose Add to Home Screen.</li></ol></>,
    help: <><p>Choose Practice, select your exam board and pick the subjects you want to study.</p>
      <p>For WAEC and NECO, choose a study area to see relevant subjects. Sign in to save sessions and review your results.</p></>,
    faq: <div className="footer-faq">
      <details><summary>Which exams can I practise?</summary><p>JAMB, WAEC and NECO are available. Published questions vary by subject.</p></details>
      <details><summary>How do study areas work?</summary><p>For WAEC and NECO, select an area such as Science or Arts. General subjects appear in each area, and All subjects lets you browse the full catalogue.</p></details>
      <details><summary>Can I sign in and study offline?</summary><p>Sign in online once on this device and leave “Remember this device for offline sign-in” enabled. Later, your password can unlock saved study material offline. Wallet, services and syncing still need internet.</p></details>
    </div>,
    offline: <><p>Sign in online once on this device and leave “Remember this device for offline sign-in” enabled. The app encrypts a small profile locally; it does not save your password or API tokens in that offline profile.</p>
      <p>Use saved sessions while offline. Wallet, purchases, identity checks and syncing need internet. Clearing browser storage can remove unsynced answers and saved sessions.</p></>,
    privacy: <><p>Your account details and session results are stored by the service. The app also keeps downloaded sessions and queued answers in your browser. If you enable offline sign-in, it stores an encrypted profile on this device; your password is not saved.</p>
      <p>Offline work stays on this device until it syncs. Clearing browser storage can remove unsynced answers and saved sessions.</p></>,
    guidelines: <><p>{settings.siteName} is a study and practice workspace. Question availability depends on the published question bank.</p>
      <p>Check the relevant exam board’s current requirements when planning an official examination. Practice scores are intended to guide revision.</p></>,
  };
  const isInstall = page === 'desktop' || page === 'mobile';
  return <dialog ref={ref} className="footer-dialog" aria-labelledby="footer-dialog-title"
    onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="footer-dialog-inner">
      <div className="footer-dialog-heading"><h2 id="footer-dialog-title">{titles[page]}</h2>
        <button className="icon-button" aria-label="Close" onClick={onClose}><Icon name="close"/></button></div>
      <div className="footer-dialog-copy">
        {isInstall && installed && <p>{settings.siteName} is already installed on this device.</p>}
        {isInstall && canInstall && !installed && <button className="button primary" onClick={() => { void installApp(); }}><Icon name="download" size={17}/> Install app</button>}
        {installMessage && <p role="status">{installMessage}</p>}
        {content[page]}
      </div>
    </div>
  </dialog>;
}

export function SiteFooter({ onExam, onSection }: { onExam: (code: string) => void; onSection: (id: string) => void }) {
  const { landing, settings } = usePortalContent();
  const [page, setPage] = useState<InfoPage | null>(null);
  const goHome = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  const sectionLink = (id: string, label: string) => <a href={'#' + id} onClick={e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault(); onSection(id);
  }}>{label}</a>;
  return <footer className="site-footer">
    <div className="footer-wrap footer-main">
      <div className="footer-about">
        <a className="footer-brand" href="#/" onClick={goHome} aria-label={settings.siteName + ' home'}><BrandMark size={34}/><strong>{settings.siteName}</strong></a>
        <p className="footer-welcome">Welcome to {settings.siteName}</p>
        <p className="footer-description">Exam practice and focused study for students in Nigeria.</p>
        <div className="footer-install">
          <span className="footer-label">Windows desktop installers</span>
          <a className="footer-install-card" href="/downloads/Kindness-One-Windows-x86-Setup.exe" download>
            <span className="footer-device-icon"><Icon name="monitor" size={21}/></span>
            <span><strong>Windows 32-bit</strong><small>Windows 7 SP1 and later</small></span>
            <Icon name="download" className="footer-external" size={16}/>
          </a>
          <a className="footer-install-card" href="/downloads/Kindness-One-Windows-x64-Setup.exe" download>
            <span className="footer-device-icon"><Icon name="monitor" size={21}/></span>
            <span><strong>Windows 64-bit</strong><small>Windows 10 and 11</small></span>
            <Icon name="download" className="footer-external" size={16}/>
          </a>
          <a className="footer-requirements-link" href="#/downloads">Requirements and install help <Icon name="arrow" size={14}/></a>
          <button className="footer-install-card" onClick={() => setPage('mobile')}>
            <span className="footer-device-icon"><Icon name="phone" size={21}/></span>
            <span><strong>Mobile app</strong><small>Install from browser</small></span>
            <Icon name="external" className="footer-external" size={15}/>
          </button>
        </div>
      </div>
      <nav className="footer-column" aria-label="Exams"><h2>Exams</h2>
        <span className="footer-subheading">Exam boards</span>
        {['WAEC', 'NECO', 'JAMB'].map(code => <button key={code} onClick={() => onExam(code)}>{code}</button>)}
      </nav>
      <nav className="footer-column" aria-label="Explore"><h2>Explore</h2>
        {sectionLink('exam-boards', 'Exam boards')}
        <a href="#/practice">Practice</a><a href="#/bank">Question bank</a><a href="#/news">Education news</a><a href="#/downloads">Windows downloads</a><a href="#/results">My results</a>
        {landing.showHowItWorks && sectionLink('how-it-works', 'How it works')}
      </nav>
      <nav className="footer-column" aria-label="Support"><h2>Support</h2>
        <button onClick={() => setPage('help')}>Help centre</button>
        <button onClick={() => setPage('faq')}>FAQ</button>
        <button onClick={() => setPage('offline')}>Offline help</button>
        {settings.supportEmail && <a href={'mailto:' + settings.supportEmail}>{settings.supportEmail}</a>}
      </nav>
      <nav className="footer-column" aria-label="Legal and privacy"><h2>Legal & privacy</h2>
        <button onClick={() => setPage('privacy')}>Privacy & data</button>
        <button onClick={() => setPage('guidelines')}>Usage guidelines</button>
      </nav>
    </div>
    <div className="footer-bottom"><div className="footer-wrap footer-bottom-inner">
      <div className="footer-bottom-copy"><p>© {new Date().getFullYear()} {settings.siteName}. All rights reserved.</p><small>Forwarded By Imam Musa Family</small></div>
      <nav className="footer-shortcuts" aria-label="Quick links">
        {[
          { href: '#/', icon: 'home', label: 'Home' }, { href: '#/practice', icon: 'clipboard', label: 'Practice' },
          { href: '#/bank', icon: 'book', label: 'Question bank' }, { href: '#/results', icon: 'chart', label: 'My results' },
        ].map(link => <a key={link.label} href={link.href} onClick={link.href === '#/' ? goHome : undefined} aria-label={link.label} title={link.label}><Icon name={link.icon} size={17}/></a>)}
      </nav>
    </div></div>
    {page && <InfoDialog key={page} page={page} onClose={() => setPage(null)}/>}
  </footer>;
}
