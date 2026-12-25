import { checkPath, isResultBoard, isTokenBoard, resultBoards, resultResources, tokenBoards, tokenPath, type ResultBoard } from './result-services';
import { Icon } from './visuals';
import { BoardLogo, CheckerSample } from './BoardArtwork';
import { usePortalContent } from './PortalProvider';
import { displayNaira } from './portal-content';
import './result-services.css';
import { JambOrderForm, ResultTokenPurchasePanel } from './ServiceDirectory';

export function ServiceHighlights() {
  const { services } = usePortalContent();
  const tokens = tokenBoards.filter(board => services.showTokens && services.tokens[board].visible);
  if (!tokens.length && !services.showChecking) return null;
  return <div className="service-highlights">
    <div className="board-picker-label second-label">RESULT SERVICES</div>
    <div className="board-picker-grid">
      {tokens.map((board, index) => <a key={board} className={'board-tile ' + ['mint', 'rose', 'sky', 'violet'][index]} href={tokenPath(board)}>
        <span className="board-tile-icon"><BoardLogo board={board}/></span>
        <span className="board-tile-copy"><span><strong>{board} result checking token</strong></span><em>{displayNaira(services.tokens[board].displayPrice) || 'Token information'}</em></span>
        <Icon name="chevron" className="board-tile-arrow" size={16}/>
      </a>)}
      {services.showChecking && <a className="board-tile violet" href={checkPath()}>
        <span className="board-tile-icon"><Icon name="search" size={23}/></span>
        <span className="board-tile-copy"><span><strong>Result checking</strong></span><em className="result-board-caption">WAEC, NECO, NABTEB, JAMB & NBAIS</em></span>
        <Icon name="chevron" className="board-tile-arrow" size={16}/>
      </a>}
    </div>
  </div>;
}

export function ServicesPanel() {
  const { services } = usePortalContent();
  const tokens = tokenBoards.filter(board => services.showTokens && services.tokens[board].visible);
  if (!tokens.length && !services.showChecking && !services.showJamb && !services.showVtu) return null;
  return <section className="page-section services-panel">
    <div className="section-heading"><div><h2>Student services in one place</h2><p>Buy exam tokens, check results, request JAMB services, verify NIN or BVN and access VTU essentials from one trusted workspace.</p></div>
      <a className="text-button" href="#/services">All services <Icon name="arrow" size={16}/></a></div>
    <div className="service-link-grid">
      {!!tokens.length && <ServiceLink title="Buy exam PINs" description="Genuine WAEC, NECO, NABTEB & NBAIS tokens" icon="clipboard" href="#/pins"/>}
      {services.showChecking && <ServiceLink title="Result checking" description="WAEC, NECO, NABTEB, JAMB & NBAIS" icon="search" href={checkPath()}/>}
      {services.showJamb && <ServiceLink title="JAMB services" description="Results, admissions and candidate support" icon="briefcase" href="#/services/jamb"/>}
      <ServiceLink title="NIN verification" description="NIN lookup and information services" icon="user" href="#/identity/nin"/>
      <ServiceLink title="BVN verification" description="Request a BVN verification slip" icon="briefcase" href="#/identity/bvn"/>
      {services.showVtu && <ServiceLink title="VTU services" description="Airtime, data and everyday essentials" icon="layers" href="#/vtu"/>}
    </div>
  </section>;
}

function ServiceLink({ title, description, icon, href, board }: { title: string; description: string; icon: string; href: string; board?: ResultBoard }) {
  return <a className="service-link" href={href}>
    <span className="service-link-icon">{board ? <BoardLogo board={board}/> : <Icon name={icon} size={22}/>}</span>
    <span><strong>{title}</strong><small>{description}</small></span><Icon name="chevron" size={17}/>
  </a>;
}

export function ResultServicesPage({ parts, auth, onAuth }: { parts: string[]; auth: import('./types').AuthState | null; onAuth: () => void }) {
  const { services } = usePortalContent();
  const kind = parts[1];
  const board = parts[2];
  const tokens = tokenBoards.filter(item => services.showTokens && services.tokens[item].visible);
  const checks = resultBoards.filter(item => services.showChecking && services.checkBoards[item]);
  if ((kind === 'token' && (!services.showTokens || (isTokenBoard(board) && !services.tokens[board].visible))) ||
      (kind === 'check' && (!services.showChecking || (isResultBoard(board) && !services.checkBoards[board]))) || (kind === 'jamb' && !services.showJamb)) {
    return <div className="content-page services-page"><h1>Service unavailable</h1><p>This service is currently hidden from the directory.</p><a className="text-button" href="#/services">← All result services</a></div>;
  }
  if (kind === 'jamb') return <div className="content-page services-page">
    <a className="text-button service-back" href="#/services">← All result services</a>
    <div className="page-title"><span className="eyebrow">STUDENT SERVICES</span><h1>JAMB services</h1><p>Results, admissions and candidate support services in one place.</p></div>
    <JambOrderForm auth={auth} onAuth={onAuth}/>
    <p className="notice">You can also use the official JAMB e-Facility to see options linked to your candidate profile. <a href={resultResources.JAMB.result} target="_blank" rel="noopener noreferrer">Open JAMB e-Facility</a></p>
  </div>;
  const selected: ResultBoard | undefined = kind === 'token' && isTokenBoard(board) ? board : kind === 'check' && isResultBoard(board) ? board : undefined;
  if (selected) {
    const token = kind === 'token';
    const url = token ? resultResources[selected].token : resultResources[selected].result;
    return <div className="content-page services-page">
      <a className="text-button service-back" href={token ? '#/services' : checkPath()}>← {token ? 'All result services' : 'Choose another board'}</a>
      <div className="page-title"><span className="eyebrow">RESULT SERVICES</span><h1>{selected} {token ? 'result token' : 'result checking'}</h1>
        <p>{token ? 'Get a genuine result checking token and continue with confidence.' : 'Continue to the exam board’s official result service.'}</p></div>
      <section className="panel service-detail">
        <span className="service-link-icon"><BoardLogo board={selected}/></span>
        <h2>{token ? 'Token availability' : 'Official result portal'}</h2>
        <p>{token ? 'View the current price and stock, then purchase your token securely through Kindness One.' : 'Use the official portal to check your result. Have the details requested by your exam board ready.'}</p>
        {token && isTokenBoard(selected) && <ResultTokenPurchasePanel board={selected} auth={auth} onAuth={onAuth}/>}
        {!token && services.checkBoards[selected] && <p className="notice">This board currently offers official result checking through its portal.</p>}
        <CheckerSample board={selected}/>
        {url && <a className="button primary" href={url} target="_blank" rel="noopener noreferrer">Open {selected} official site <Icon name="external" size={17}/></a>}
      </section>
      {selected === 'JAMB' && <p className="notice">For other JAMB services, visit the official e-Facility portal to see the options available to you.</p>}
    </div>;
  }
  if (kind === 'check' && !board) return <div className="content-page services-page">
    <a className="text-button service-back" href="#/services">← All result services</a>
    <div className="page-title"><span className="eyebrow">RESULT SERVICES</span><h1>Check your result</h1><p>Select an exam board and continue to the right result-checking option.</p></div>
    <div className="service-link-grid">{checks.map(item => <ServiceLink key={item} title={item + ' results'} description="Open result checking options" icon="search" board={item} href={checkPath(item)}/>)}</div>
    <section className="panel sample-gallery"><h2>Sample result checker cards</h2><p>Examples to help you recognise a result checker card.</p>
      <div className="sample-grid">{checks.map(item => <CheckerSample key={item} board={item}/>)}</div>
    </section>
  </div>;
  return <div className="content-page services-page">
    <div className="page-title"><span className="eyebrow">STUDENT SERVICES</span><h1>All student services</h1><p>Exam tokens, result checking, JAMB support, separate NIN and BVN verification pages, and VTU essentials.</p></div>
    <div className="service-link-grid">
      {tokens.map(item => <ServiceLink key={item} title={item + ' result token'} description={displayNaira(services.tokens[item].displayPrice) || 'Token information'} icon="clipboard" board={item} href={tokenPath(item)}/>)}
      {services.showChecking && <ServiceLink title="Result checking" description="WAEC, NECO, NABTEB, JAMB & NBAIS" icon="search" href={checkPath()}/>}
      {services.showJamb && <ServiceLink title="JAMB services" description="Results, admissions and candidate support" icon="briefcase" href="#/services/jamb"/>}
      <ServiceLink title="NIN verification" description="NIN lookup and information services" icon="user" href="#/identity/nin"/>
      <ServiceLink title="BVN verification" description="Request a BVN verification slip" icon="briefcase" href="#/identity/bvn"/>
      {services.showVtu && <ServiceLink title="VTU services" description="Airtime, data and everyday essentials" icon="layers" href="#/vtu"/>}
    </div>
  </div>;
}
