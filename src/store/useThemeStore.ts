import { create } from 'zustand';

export type ThemeMode = 'dark' | 'light' | 'system';

interface ThemeState {
  mode: ThemeMode;
  effectiveTheme: 'dark' | 'light';
  setMode: (mode: ThemeMode) => void;
  initTheme: () => void;
}

let mediaQueryBound = false;

function readSavedMode(): ThemeMode | null {
  try {
    const mode = localStorage.getItem('downloadhub_theme');
    return mode === 'dark' || mode === 'light' || mode === 'system' ? mode : null;
  } catch { return null; }
}

function cacheMode(mode: ThemeMode) {
  try { localStorage.setItem('downloadhub_theme', mode); } catch { /* SQLite persists the preference. */ }
}

function resolveEffectiveTheme(mode: ThemeMode): 'dark' | 'light' {
  if (mode === 'system') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return mode;
}

function applyThemeToDocument(effective: 'dark' | 'light') {
  const root = document.documentElement;
  if (effective === 'dark') {
    root.classList.add('dark');
    root.classList.remove('light');
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
  }
  root.dataset.theme = effective;
  root.style.colorScheme = effective;
  root.style.backgroundColor = effective === 'dark' ? '#111215' : '#F2F8F7';
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: readSavedMode() || 'dark',
  effectiveTheme: 'dark',

  setMode: (mode: ThemeMode) => {
    cacheMode(mode);
    const effective = resolveEffectiveTheme(mode);
    applyThemeToDocument(effective);
    set({ mode, effectiveTheme: effective });

    // Sync to Electron settings
    if (window.electronAPI) {
      window.electronAPI.saveSettings({ theme: mode }).catch(() => {});
    }
  },

  initTheme: () => {
    const saved = readSavedMode() || 'dark';
    const effective = resolveEffectiveTheme(saved);
    applyThemeToDocument(effective);
    set({ mode: saved, effectiveTheme: effective });

    if (!readSavedMode() && window.electronAPI?.getSettings) {
      window.electronAPI
        .getSettings()
        .then((settings) => {
          if (!readSavedMode() && settings?.theme && ['dark', 'light', 'system'].includes(settings.theme)) {
            const eff = resolveEffectiveTheme(settings.theme);
            cacheMode(settings.theme);
            applyThemeToDocument(eff);
            set({ mode: settings.theme, effectiveTheme: eff });
          }
        })
        .catch(() => {});
    }

    if (!mediaQueryBound) {
      mediaQueryBound = true;
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (get().mode === 'system') {
          const newEff = resolveEffectiveTheme('system');
          applyThemeToDocument(newEff);
          set({ effectiveTheme: newEff });
        }
      });
    }
  },
}));
