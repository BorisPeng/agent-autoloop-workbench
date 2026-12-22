import { create } from 'zustand';
import type { Theme } from '../types/models';

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('workbench.theme') : null;

export const useThemeStore = create<ThemeState>((set) => ({
  theme: stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'dark',
  setTheme: (theme) => {
    localStorage.setItem('workbench.theme', theme);
    set({ theme });
  },
}));

export function applyTheme(theme: Theme) {
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const resolved = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}
