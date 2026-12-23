import { api } from './client';
import type {
  Capabilities,
  EventOutcome,
  Health,
  HistoryResponse,
  HubState,
  Job,
  Model,
  RuleDocument,
  RuntimeView,
  WorkbenchInfo,
} from '../../types/models';

export type FileDocument<T = unknown> = { text: string; hash: string; data?: T };

export const endpoints = {
  info: () => api.get<WorkbenchInfo>('/api/info'),
  health: () => api.get<Health>('/api/health'),
  capabilities: () => api.get<Capabilities>('/api/capabilities'),
  localWorker: () => api.get<{ name: string | null }>('/api/local-worker'),
  models: () => api.get<{ models: Model[] }>('/api/models'),
  runtime: () => api.get<RuntimeView>('/api/runtime'),
  setRuntime: (action: 'start' | 'stop') => api.post<RuntimeView | { ok: boolean }>('/api/runtime', { action }),
  state: (before?: number, signal?: AbortSignal) =>
    api.get<HubState>(`/api/state${before ? `?before=${before}` : ''}`, undefined, signal).then((state) => ({
      ...state,
      cards: (state.cards ?? []).map(card => ({ ...card, tags: card.tags ?? [] })),
      recentCards: (state.recentCards ?? []).map(card => ({ ...card, tags: card.tags ?? [] })),
      runs: state.runs ?? [],
      lines: (state.lines ?? []).map(line => ({ ...line, tags: line.tags ?? [] })),
      timers: state.timers ?? [],
      agents: state.agents ?? [],
      channels: state.channels ?? [],
      sources: state.sources ?? [],
      pauses: state.pauses ?? [],
      skipped: state.skipped ?? [],
      elsewhere: state.elsewhere ?? [],
      blocked: state.blocked ?? [],
      unrouted: state.unrouted ?? [],
    })),
  why: (id: number) => api.get<unknown>(`/api/why/${id}`),
  history: (rule?: string, before?: number) => {
    const query = new URLSearchParams();
    if (rule) query.set('rule', rule);
    if (before) query.set('before', String(before));
    return api.get<HistoryResponse>(`/api/history${query.size ? `?${query}` : ''}`);
  },
  eventOutcome: (id: number, sourceKey?: string) =>
    api.post<EventOutcome>('/api/event-outcome', { id, ...(sourceKey ? { sourceKey } : {}) }),
  rules: () => api.get<FileDocument>('/api/rules'),
  saveRules: (text: string, hash: string, save = true, run?: string) =>
    api.post<{ ok: boolean; hash: string; runError?: string }>('/api/rules', { text, hash, save, run }),
  config: () => api.get<FileDocument>('/api/settings/config'),
  saveConfig: (text: string, hash: string) => api.post<{ ok: boolean; hash: string }>('/api/settings/config', { text, hash }),
  rawSecrets: () => api.get<FileDocument>('/api/settings/secrets'),
  saveRawSecrets: (text: string, hash: string) =>
    api.post<{ ok: boolean; hash: string }>('/api/settings/secrets', { text, hash }),
  secrets: () => api.get<{ names: string[]; hash: string }>('/api/secrets'),
  secretValue: (name: string) => api.get<{ name: string; value: string }>(`/api/secrets/value?name=${encodeURIComponent(name)}`),
  changeSecret: (action: 'set' | 'remove', name: string, value: string, hash: string) =>
    api.post<{ ok: boolean; hash: string }>('/api/secrets', { action, name, value, hash }),
  probe: (data: { url: string; keys: Record<string, string>; eventType: string; answerer: string }) =>
    api.post<{ id: string }>('/api/probe', data),
  action: <T = unknown>(kind: string, id?: string | number, data: Record<string, unknown> = {}, sourceKey?: string) =>
    api.post<T>('/api/action', { kind, id, data, ...(sourceKey ? { sourceKey } : {}) }),
  cli: (args: string[], input = '') => api.post<Job>('/api/cli', { args, input }),
  startJob: (args: string[], input = '') => api.post<{ id: string }>('/api/jobs', { args, input }),
  jobs: () => api.get<Array<Omit<Job, 'output'>>>('/api/jobs'),
  job: (id: string) => api.get<Job>(`/api/jobs/${id}`),
};

export async function readRulesDocument(): Promise<{ data: RuleDocument; hash: string }> {
  const file = await endpoints.rules();
  try {
    return { data: JSON.parse(file.text) as RuleDocument, hash: file.hash };
  } catch {
    throw new Error('现有规则文件无法读取，请先修复规则文件或从备份恢复。');
  }
}

export async function writeRulesDocument(data: RuleDocument, hash: string, run?: string) {
  return endpoints.saveRules(`${JSON.stringify(data, null, 2)}\n`, hash, true, run);
}
