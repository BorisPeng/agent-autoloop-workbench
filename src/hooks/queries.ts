import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { endpoints } from '../services/api/endpoints';

export const queryKeys = {
  state: ['hub', 'state'] as const,
  health: ['hub', 'health'] as const,
  capabilities: ['hub', 'capabilities'] as const,
  info: ['hub', 'info'] as const,
  models: ['hub', 'models'] as const,
  rules: ['hub', 'rules'] as const,
  history: (rule?: string, before?: number) => ['hub', 'history', rule, before] as const,
};

export function useHubState() {
  return useQuery({
    queryKey: queryKeys.state,
    queryFn: ({ signal }) => endpoints.state(undefined, signal),
    refetchOnWindowFocus: false,
    refetchInterval: 15000,
    staleTime: 5000,
    retry: 0,
  });
}

export function useHealth() {
  return useQuery({ queryKey: queryKeys.health, queryFn: endpoints.health, refetchInterval: 15000, retry: 1 });
}

export function useCapabilities() {
  return useQuery({ queryKey: queryKeys.capabilities, queryFn: endpoints.capabilities, staleTime: Infinity });
}

export function useInfo() {
  return useQuery({ queryKey: queryKeys.info, queryFn: endpoints.info, staleTime: Infinity });
}

export function useModels() {
  return useQuery({ queryKey: queryKeys.models, queryFn: endpoints.models, staleTime: 30000 });
}

export function useInvalidateHub() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ['hub'] });
}

export function useActionMutation<T = unknown>() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, id, data, sourceKey }: { kind: string; id?: string | number; data?: Record<string, unknown>; sourceKey?: string }) =>
      endpoints.action<T>(kind, id, data, sourceKey),
    onSuccess: () => client.invalidateQueries({ queryKey: ['hub'] }),
  });
}
