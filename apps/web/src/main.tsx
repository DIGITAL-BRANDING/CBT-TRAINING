import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { PortalProvider } from './PortalProvider';
import { ThemeProvider } from './theme';
import './styles.css';
import './theme.css';

createRoot(document.getElementById('root')!).render(<React.StrictMode><ThemeProvider><PortalProvider><App/></PortalProvider></ThemeProvider></React.StrictMode>);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  // Ask the browser not to throw away saved sessions when the phone runs low on space.
  void navigator.storage?.persist?.().catch(() => {});
}
