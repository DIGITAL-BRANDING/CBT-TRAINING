import { useEffect, useRef, useState } from 'react';
import { Icon } from './visuals';
import { useTheme, type ThemeMode } from './theme';

const options: Array<{ mode: ThemeMode; label: string; description: string; icon: string }> = [
  { mode: 'light', label: 'Light', description: 'Bright and clear', icon: 'sun' },
  { mode: 'dark', label: 'Dark', description: 'Comfortable at night', icon: 'moon' },
  { mode: 'reading', label: 'Reading mode', description: 'Warm colours for long study', icon: 'book' },
];

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find(option => option.mode === theme) || options[0];
  useEffect(() => {
    const close = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, []);
  return <div className={'theme-switcher' + (compact ? ' compact' : '')} ref={ref}>
    <button className="theme-switcher-toggle" type="button" aria-haspopup="menu" aria-expanded={open}
      aria-label={'Theme: ' + current.label} onClick={() => setOpen(value => !value)}>
      <Icon name={current.icon} size={17}/><span className="theme-switcher-label">Theme</span><strong>{current.label}</strong><Icon name="down" size={13}/>
    </button>
    {open && <div className="theme-switcher-menu" role="menu" aria-label="Choose theme">
      {options.map(option => <button key={option.mode} type="button" role="menuitemradio" aria-checked={theme === option.mode}
        className={'theme-switcher-option' + (theme === option.mode ? ' selected' : '')}
        onClick={() => { setTheme(option.mode); setOpen(false); }}>
        <span className="theme-switcher-option-icon"><Icon name={option.icon} size={17}/></span>
        <span><strong>{option.label}</strong><small>{option.description}</small></span>
        {theme === option.mode && <Icon name="check" size={16}/>} 
      </button>)}
    </div>}
  </div>;
}
