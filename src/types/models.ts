export type RunState = 'queued' | 'claimed' | 'unknown' | 'done' | 'nothing' | 'failed' | 'cancelled';
export type CardState = 'open' | 'decided' | 'closed';
export type Theme = 'dark' | 'light' | 'system';

export interface Usage {
  input?: number;
  output?: number;
  cached?: number;
  cost?: number;
}

export interface Spending {
  rounds: number;
  tokens: number;
  cached: number;
  cost: number;
  missingTokens: number;
  missingCost: number;
}

export interface Totals {
  running: number;
  queued: number;
  retrying: number;
  unknown: number;
  done: number;
  doneToday: number;
  nothing: number;
  attention: number;
  usage: { input: number; output: number; cost: number };
}

export interface RunEvent {
  source: string;
  type: string;
  subject: string | null;
  summary: string;
  link: string | null;
}

export interface Run {
  id: number;
  rule: string;
  tags: string[];
  agent: string;
  state: RunState;
  attempts: number;
  createdAt: string;
  claimedAt: string | null;
  finishedAt: string | null;
  notBefore: string | null;
  summary: string;
  error: string;
  link: string;
  session: string | null;
  usage: Usage | null;
  stopping: boolean;
  manual: boolean;
  events: RunEvent[];
}

export interface Card {
  id: number;
  version: number;
  ref: string | null;
  kind: 'ask' | 'notice';
  state: CardState;
  title: string;
  text: string;
  options: string[];
  recommend: number | null;
  choice: number | null;
  answer: string | null;
  by: string | null;
  result: string | null;
  link: string | null;
  rule?: string;
  createdAt: string;
  decidedAt: string | null;
  closedAt: string | null;
  tags: string[];
  lane?: string;
  about?: string;
}

export interface Limited {
  until: string;
  reason: string;
  since: string;
}

export interface Agent {
  id: string;
  name: string;
  use: string;
  worker: string;
  program?: string;
  fallback?: string;
  seenAt: string | null;
  online: boolean;
  totals: Totals;
  limited: Limited | null;
}

export interface Channel {
  id: string;
  name: string;
  seenAt: string | null;
  online: boolean;
  lastFailure?: { card: number; tries: number; error: string; givenUp: boolean };
}

export interface Source {
  id: string;
  name: string;
  events: number;
}

export interface SkippedEvent {
  id: number;
  source: string;
  type: string;
  subject: string | null;
  summary: string;
  receivedAt: string;
  rules: string[];
}

export interface Pause {
  name: string;
  by: string;
  reason: string;
  since: string;
  until: string | null;
  skipped: { count: number; events: SkippedEvent[] } | null;
}

export interface RuleLine {
  id: string;
  name: string;
  group: string;
  tags: string[];
  agent: string;
  source: string;
  types: string[];
  every: string | null;
  next: string | null;
  totals: Totals;
  paused: Pause | null;
  skippedAt: string | null;
}

export interface Timer {
  rule: string;
  lane: string;
  key: string;
  about?: string;
  at: string;
}

export interface ElsewhereTask {
  id: string;
  name: string;
  source: string;
  agent: string;
  cron: string;
  every: string;
  next: string;
  where: string;
  model?: string;
  effort?: string;
}

export interface BlockedEvent {
  source: string;
  type: string;
  subject: string | null;
  summary: string;
  hops: number;
  blockedLimit: number;
  originRun: number | null;
  receivedAt: string;
}

export interface HubState {
  seq: number;
  now: string;
  timezone: string;
  spending: { today: Spending; week: Spending };
  totals: Totals;
  cards: Card[];
  recentCards: Card[];
  timers: Timer[];
  sources: Source[];
  lines: RuleLine[];
  pauses: Pause[];
  skipped: SkippedEvent[];
  elsewhere: ElsewhereTask[];
  agents: Agent[];
  channels: Channel[];
  runs: Run[];
  hasMore: boolean;
  nextBefore: number | null;
  blocked: BlockedEvent[];
  unrouted: Array<{ id?: number; source: string; type: string; subject?: string | null; summary?: string }>;
}

export interface Capabilities {
  agentFallback: boolean;
  ruleTags: boolean;
  codexThread: boolean;
  wakeups: boolean;
  doneRequiresReceipt: boolean;
  ruleTitle: boolean;
  ruleMaxActive: boolean;
  agentMaxActive: boolean;
  agentTier: boolean;
  defaultChannels: boolean;
  elsewhereModel: boolean;
  zcode: boolean;
  delivery: boolean;
  deliveryOptions: Record<string, boolean>;
  history: boolean;
  replay: boolean;
  eventOutcome: boolean;
}

export interface WorkbenchInfo {
  home: string;
  app: string;
  rulesFile: string;
  node: string;
  cli: string;
  localVersion: string | null;
  localCommit: string | null;
}

export interface Health {
  ok: boolean;
  commit: string | null;
}

export interface RuntimeView {
  state: 'running' | 'stopped';
  pid?: number;
  startedAt?: string;
  code: number | null;
  output: string;
}

export interface Job {
  id: string;
  command: string;
  startedAt: string;
  done: boolean;
  code: number | null;
  output?: string;
  truncated?: boolean;
  error?: string;
}

export interface Model {
  id: string;
  name: string;
  efforts: string[];
}

export interface RuleDocument {
  timezone?: string;
  askFirst?: string[];
  sources: Record<string, { name: string; adapter?: string }>;
  agents: Record<string, AgentConfig>;
  channels: Record<string, { name: string; answerers?: string[]; links?: boolean }>;
  defaultChannels?: string[];
  rules: RuleConfig[];
  elsewhere?: ElsewhereConfig[];
}

export interface AgentConfig {
  name: string;
  worker: string;
  use: string;
  model?: string;
  effort?: string;
  tier?: string;
  access?: 'read' | 'edit' | 'full';
  command?: string[];
  program?: string;
  timeout?: number;
  maxActive?: number;
  fallback?: string;
}

export interface RuleConfig {
  name: string;
  when: { source: string; types: string[] } | { cron: string };
  to: string;
  cwd: string;
  skill?: string;
  prompt?: string;
  title?: string;
  tags?: string[];
  group?: string;
  parallel?: number;
  maxActive?: number;
  doneRequiresReceipt?: boolean;
  resume?: boolean;
  tell?: 'always' | 'needed' | 'never';
  emits?: { source: string; types: string[] };
  channels?: string[];
}

export interface ElsewhereConfig {
  name: string;
  source: string;
  to: string;
  cron: string;
  where: string;
  model?: string;
  effort?: string;
  cwd?: string;
  skill?: string;
  prompt?: string;
}

export interface EventOutcome {
  event: number;
  routed: string[];
  paused: string[];
  runs: Array<{ rule: string; run: number; state: RunState; summary?: string | null; error?: string | null }>;
}

export interface HistoryResponse {
  runs: Run[];
  before: number | null;
}
