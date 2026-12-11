import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light' | 'system';

interface ThemeState {
  mode: ThemeMode;
  effectiveTheme: 'dark' | 'light';
  setMode: (mode: ThemeMode) => void;
  initTheme: () => void;
}

function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: (localStorage.getItem('downloadhub_theme') as ThemeMode) || 'dark',
  effectiveTheme: 'dark',

  setMode: (mode: ThemeMode) => {
    localStorage.setItem('downloadhub_theme', mode);
    const effective = resolveEffectiveTheme(mode);
    if (effective === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    set({ mode, effectiveTheme: effective });

    // Sync to Electron settings
    if (window.electronAPI) {
      window.electronAPI.saveSettings({ theme: mode }).catch(() => {});
    }
  },

  initTheme: () => {
    const saved = (localStorage.getItem('downloadhub_theme') as ThemeMode) || 'dark';
    const effective = resolveEffectiveTheme(saved);
    if (effective === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    set({ mode: saved, effectiveTheme: effective });

    // Listen to OS theme changes if in system mode
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (get().mode === 'system') {
        const newEff = resolveEffectiveTheme('system');
        if (newEff === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        set({ effectiveTheme: newEff });
      }
    });
  },
}));
