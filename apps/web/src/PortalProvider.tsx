import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { publishedContent, readDraft, type PortalContent } from './portal-content';
import './portal.css';

export const PortalContext = createContext<PortalContent>(publishedContent);
export const usePortalContent = () => useContext(PortalContext);

export function PortalProvider({ children }: { children: ReactNode }) {
  const preview = new URLSearchParams(window.location.search).get('preview') === '1';
  const [content, setContent] = useState(() => preview ? readDraft() || publishedContent : publishedContent);
  useEffect(() => {
    if (!preview) return;
    const update = () => setContent(readDraft() || publishedContent);
    window.addEventListener('storage', update);
    return () => window.removeEventListener('storage', update);
  }, [preview]);
  useEffect(() => { document.title = content.settings.siteName + ' — Exam practice'; }, [content.settings.siteName]);
  const style = { '--portal-accent': content.settings.accent } as CSSProperties;
  return <PortalContext.Provider value={content}><div className="portal-root" style={style}>
    {preview && <div className="portal-preview-bar">Draft preview · Changes are visible in this browser only.
      <a href={window.location.pathname + window.location.hash}>Exit preview</a></div>}
    {children}
  </div></PortalContext.Provider>;
}
