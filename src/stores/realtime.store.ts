import { create } from 'zustand';

interface RealtimeState {
  status: 'connecting' | 'live' | 'offline';
  lastFact: number | null;
  setStatus: (status: RealtimeState['status']) => void;
  setLastFact: (id: number) => void;
}

export const useRealtimeStore = create<RealtimeState>((set) => ({
  status: 'connecting',
  lastFact: null,
  setStatus: (status) => set({ status }),
  setLastFact: (id) => set({ lastFact: id }),
}));
