import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, type ReactNode } from 'react';
import { FactStream } from '../services/stream/fact-stream';
import { useHubState } from '../hooks/queries';
import { useRealtimeStore } from '../stores/realtime.store';
import { useThemeStore, applyTheme } from '../stores/theme.store';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: 1 },
    mutations: { retry: 0 },
  },
});

function ThemeBridge() {
  const theme = useThemeStore((state) => state.theme);
  useEffect(() => {
    applyTheme(theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => applyTheme(theme);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [theme]);
  return null;
}

function StreamBridge() {
  const state = useHubState();
  const setStatus = useRealtimeStore((store) => store.setStatus);
  const setLastFact = useRealtimeStore((store) => store.setLastFact);

  useEffect(() => {
    if (state.isError) setStatus('offline');
    if (!state.data) return;
    const token = document.querySelector<HTMLMetaElement>('meta[name="workbench-token"]')?.content ?? '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stream = new FactStream(state.data.seq, token, {
      onStatus: setStatus,
      onFact: (id) => {
        setLastFact(id);
        clearTimeout(timer);
        timer = setTimeout(() => void state.refetch(), 220);
      },
    });
    const stop = stream.start();
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [state.data?.seq, state.isError, state.refetch, setLastFact, setStatus]);

  return null;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeBridge />
      <StreamBridge />
      {children}
    </QueryClientProvider>
  );
}
