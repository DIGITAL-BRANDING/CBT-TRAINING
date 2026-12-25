import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type ThemeMode = 'light' | 'dark' | 'reading';
const THEME_KEY = 'kindness-theme-v2';
const LEGACY_THEME_KEY = 'kindness-theme-v1';
const modes: ThemeMode[] = ['light', 'dark', 'reading'];

function readTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY) as ThemeMode | null;
    if (saved && modes.includes(saved)) return saved;
    const legacy = localStorage.getItem(LEGACY_THEME_KEY) as ThemeMode | null;
    // v1 defaulted to light, so preserve only explicit non-default themes.
    return legacy === 'dark' || legacy === 'reading' ? legacy : 'reading';
  } catch { return 'reading'; }
}

type ThemeContextValue = { theme: ThemeMode; setTheme: (theme: ThemeMode) => void };
const ThemeContext = createContext<ThemeContextValue>({ theme: 'reading', setTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(readTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme === 'dark' ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* Browser storage may be unavailable. */ }
  }, [theme]);
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
