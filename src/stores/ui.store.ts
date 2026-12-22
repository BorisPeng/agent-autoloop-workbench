import { create } from 'zustand';
import type { Agent, Card, RuleLine, Run } from '../types/models';

export type DetailSelection =
  | { type: 'task'; id: string; payload?: RuleLine }
  | { type: 'run'; id: number; payload?: Run }
  | { type: 'card'; id: number; payload?: Card }
  | { type: 'agent'; id: string; payload?: Agent }
  | { type: 'event'; id: number }
  | null;

export interface Toast {
  id: string;
  title: string;
  description?: string;
  tone: 'neutral' | 'success' | 'warning' | 'danger';
}

interface UiState {
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  commandOpen: boolean;
  detail: DetailSelection;
  detailWidth: number;
  toasts: Toast[];
  setSidebarCollapsed: (value: boolean) => void;
  setSidebarWidth: (value: number) => void;
  setCommandOpen: (value: boolean) => void;
  openDetail: (detail: DetailSelection) => void;
  closeDetail: () => void;
  setDetailWidth: (value: number) => void;
  toast: (toast: Omit<Toast, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const collapsed = localStorage.getItem('workbench.sidebar.collapsed') === 'true';
const width = Number(localStorage.getItem('workbench.sidebar.width') || 240);

export const useUiStore = create<UiState>((set) => ({
  sidebarCollapsed: collapsed,
  sidebarWidth: Number.isFinite(width) ? Math.min(300, Math.max(200, width)) : 240,
  commandOpen: false,
  detail: null,
  detailWidth: 420,
  toasts: [],
  setSidebarCollapsed: (value) => {
    localStorage.setItem('workbench.sidebar.collapsed', String(value));
    set({ sidebarCollapsed: value });
  },
  setSidebarWidth: (value) => {
    const next = Math.min(300, Math.max(200, value));
    localStorage.setItem('workbench.sidebar.width', String(next));
    set({ sidebarWidth: next });
  },
  setCommandOpen: (value) => set({ commandOpen: value }),
  openDetail: (detail) => set({ detail }),
  closeDetail: () => set({ detail: null }),
  setDetailWidth: (value) => set({ detailWidth: Math.min(720, Math.max(320, value)) }),
  toast: (toast) => {
    const id = crypto.randomUUID();
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })), 4200);
  },
  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((item) => item.id !== id) })),
}));
