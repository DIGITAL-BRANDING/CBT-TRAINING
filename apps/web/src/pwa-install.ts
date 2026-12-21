import { useEffect, useState } from 'react';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pending: InstallEvent | null = null;
let installed = typeof window !== 'undefined' && (
  window.matchMedia('(display-mode: standalone)').matches ||
  Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
);
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    pending = event as InstallEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => { pending = null; installed = true; notify(); });
}

export function usePwaInstall() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n => n + 1);
    listeners.add(update);
    update();
    return () => { listeners.delete(update); };
  }, []);
  async function install() {
    if (!pending) return 'unavailable' as const;
    const event = pending;
    pending = null;
    notify();
    try {
      await event.prompt();
      return (await event.userChoice).outcome;
    } catch { return 'unavailable' as const; }
  }
  return { canInstall: !!pending, installed, install };
}
