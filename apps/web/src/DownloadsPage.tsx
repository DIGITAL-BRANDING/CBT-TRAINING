import { BrandMark, Icon } from './visuals';
import { ThemeSwitcher } from './ThemeSwitcher';
import { SiteFooter } from './SiteFooter';
import { usePortalContent } from './PortalProvider';
import './downloads.css';

type DownloadsPageProps = {
  signedIn: boolean;
  onStart: () => void;
  onSignIn: () => void;
  onWorkspace: () => void;
  onExam: (code: string) => void;
};

const installers = [
  {
    key: 'x86', title: 'Windows 32-bit', version: 'Legacy Desktop · v0.1.0',
    file: '/downloads/Kindness-One-Windows-x86-Setup.exe', size: 'About 1.5 MB',
    requirement: 'Windows 7 SP1, Windows 8 / 8.1, Windows 10, or Windows 11. Requires .NET Framework 4.6.1 or later.',
    details: 'Native x86 application. Offline account sign-in and saved CBT practice / timed exam are available. Other services need internet.',
    tone: 'violet',
  },
  {
    key: 'x64', title: 'Windows 64-bit', version: 'Desktop · v1.0.2',
    file: '/downloads/Kindness-One-Windows-x64-Setup.exe', size: 'About 11.4 MB',
    requirement: '64-bit Windows 10 or Windows 11.',
    details: 'Current Flutter desktop edition for supported 64-bit Windows computers.',
    tone: 'teal',
  },
];

export function DownloadsPage(props: DownloadsPageProps) {
  const { settings } = usePortalContent();
  return <div className="downloads-page">
    <header className="downloads-header">
      <div className="downloads-header-inner">
        <a className="downloads-brand" href="#/" aria-label={settings.siteName + ' home'}><BrandMark size={40}/><span>{settings.siteName}</span></a>
        <nav aria-label="Main navigation"><a href="#/">Home</a><a href="#/practice">Practice</a><a href="#/news">Education news</a><a className="current" href="#/downloads">Downloads</a></nav>
        <div className="downloads-header-actions"><ThemeSwitcher compact/>
          {props.signedIn ? <button className="downloads-primary" onClick={props.onWorkspace}>Workspace</button> : <><button className="downloads-secondary" onClick={props.onSignIn}>Sign in</button><button className="downloads-primary" onClick={props.onStart}>Create account</button></>}
        </div>
      </div>
    </header>
    <main className="downloads-content">
      <div className="downloads-intro">
        <span className="downloads-eyebrow">KINDNESS ONE DESKTOP</span>
        <h1>Choose the right Windows download.</h1>
        <p>Get the installer that matches your Windows system. Both downloads are native desktop apps; neither opens the CBT workspace in a browser.</p>
      </div>
      <section className="downloads-grid" aria-label="Windows installers">
        {installers.map(item => <article className={'download-card ' + item.tone} key={item.key}>
          <div className="download-card-heading"><span className="download-card-icon"><Icon name="monitor" size={24}/></span><span className="download-architecture">{item.key.toUpperCase()}</span></div>
          <h2>{item.title}</h2><p className="download-version">{item.version} <span>·</span> {item.size}</p>
          <div className="download-requirement"><strong>Requirements</strong><p>{item.requirement}</p></div>
          <p className="download-details">{item.details}</p>
          <a className="download-button" href={item.file} download><Icon name="download" size={18}/> Download installer</a>
        </article>)}
      </section>
      <aside className="downloads-note">
        <Icon name="help" size={21}/><div><strong>Before you install</strong><p>Close any previous Kindness One installer before starting. These setup files are currently unsigned, so Windows may show a publisher warning. Only run an installer you downloaded from this Kindness One site.</p></div>
      </aside>
      <section className="downloads-help">
        <h2>Need help choosing?</h2>
        <p>On your computer, open <strong>Settings → System → About</strong> and check “System type.” Choose 32-bit when it says 32-bit operating system; choose 64-bit when it says 64-bit operating system.</p>
        <p>The 32-bit installer supports Windows 7 only with Service Pack 1. Windows 7 and Windows 8.1 are no longer supported by Microsoft; install available security updates before using them.</p>
      </section>
    </main>
    <SiteFooter onExam={props.onExam} onSection={id => { window.location.hash = '#' + id; }}/>
  </div>;
}
