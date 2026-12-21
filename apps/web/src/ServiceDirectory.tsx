import { BoardLogo } from './BoardArtwork';
import { usePortalContent } from './PortalProvider';
import { boardImages, tokenBoards, tokenPath } from './result-services';
import { displayNaira } from './portal-content';
import { Icon } from './visuals';
import './service-directory.css';

export function ExamPinsPage() {
  const { services } = usePortalContent();
  const boards = tokenBoards.filter(board => services.showTokens && services.tokens[board].visible);
  return <div className="content-page directory-page">
    <div className="page-title"><span className="eyebrow">EXAM SERVICES</span><h1>Buy exam PINs</h1>
      <p>Explore result checking PINs for WAEC, NECO, NABTEB and NBAIS.</p></div>
    <p className="notice">K-Tech checkout is not connected yet. You can view each PIN’s details and official options.</p>
    {boards.length ? <div className="pin-grid">{boards.map(board => <article className="pin-card" key={board}>
      <div className="pin-art"><img src={boardImages[board].sample || boardImages[board].logo} alt={board + ' result checker sample'} loading="lazy"/>
        <span className="pin-art-icon"><Icon name="clipboard" size={20}/></span></div>
      <div className="pin-card-body"><div className="pin-card-title"><BoardLogo board={board}/><h2>{board} result checker</h2></div>
        <div className="pin-meta"><strong>{displayNaira(services.tokens[board].displayPrice) || 'Price pending'}</strong><span>Not connected</span></div>
        <a className="button primary" href={tokenPath(board)}>View PIN options <Icon name="arrow" size={16}/></a>
      </div>
    </article>)}</div> : <div className="panel service-detail"><h2>No PINs listed</h2><p>PIN services are currently hidden from the directory.</p></div>}
  </div>;
}

const vtuCategories = [
  { code: 'airtime', title: 'Airtime', icon: 'phone', description: 'Mobile airtime top-ups for supported networks.' },
  { code: 'data', title: 'Data bundles', icon: 'wifi', description: 'Mobile data plans for supported networks.' },
  { code: 'electricity', title: 'Electricity', icon: 'spark', description: 'Prepaid and postpaid electricity services.' },
] as const;

export function VtuPage({ category }: { category?: string }) {
  const { services } = usePortalContent();
  if (!services.showVtu) return <div className="content-page directory-page"><h1>VTU services unavailable</h1><p>VTU is currently hidden from the directory.</p></div>;
  const selected = vtuCategories.find(item => item.code === category);
  if (selected) return <div className="content-page directory-page">
    <a className="text-button service-back" href="#/vtu">← All VTU services</a>
    <div className="page-title"><span className="eyebrow">VTU SERVICES</span><h1>{selected.title}</h1><p>{selected.description}</p></div>
    <section className="panel service-detail"><span className="service-link-icon"><Icon name={selected.icon} size={24}/></span>
      <h2>Provider not connected</h2><p>This service will be available when a VTU provider is connected.</p>
      <a className="button secondary" href="#/vtu">Back to VTU</a></section>
  </div>;
  return <div className="content-page directory-page">
    <div className="page-title"><span className="eyebrow">STUDENT SERVICES</span><h1>VTU services</h1><p>Browse airtime, data and electricity services.</p></div>
    <p className="notice">VTU transactions are not connected yet.</p>
    <div className="vtu-grid">{vtuCategories.map(item => <a className="panel vtu-card" key={item.code} href={'#/vtu/' + item.code}>
      <span className="service-link-icon"><Icon name={item.icon} size={24}/></span><h2>{item.title}</h2><p>{item.description}</p>
      <span className="text-button">View details <Icon name="arrow" size={16}/></span>
    </a>)}</div>
  </div>;
}
