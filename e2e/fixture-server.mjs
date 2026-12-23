import http from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.resolve(process.env.AGENT_AUTOLOOP_APP || path.join(root, '..', 'app'));
const home = await mkdtemp(path.join(tmpdir(), 'workbench-e2e-'));
const now = new Date().toISOString();
const state = {
  seq: 42,
  now,
  timezone: 'Asia/Shanghai',
  spending: {
    today: { rounds: 3, tokens: 125000, cached: 32000, cost: 1.24, missingTokens: 1, missingCost: 1 },
    week: { rounds: 18, tokens: 980000, cached: 210000, cost: 8.42, missingTokens: 2, missingCost: 3 },
  },
  totals: { running: 1, queued: 1, retrying: 0, unknown: 0, done: 12, doneToday: 3, nothing: 1, attention: 1, usage: { input: 800000, output: 180000, cost: 8.42 } },
  cards: [{ id: 101, version: 1, ref: null, kind: 'ask', state: 'open', title: '请选择部署环境', text: '这次发布需要确认目标环境。', options: ['预发布', '生产'], recommend: 0, choice: null, answer: null, by: null, result: null, link: null, rule: '每日检查', createdAt: now, decidedAt: null, closedAt: null, tags: ['发布'], lane: '#42', about: '选择后会继续完成发布。' }],
  recentCards: [{ id: 100, version: 1, ref: null, kind: 'notice', state: 'done', title: '检查完成', text: '所有检查通过。', options: [], recommend: null, choice: null, answer: null, by: '本人', result: '已确认', link: null, rule: '每日检查', createdAt: now, decidedAt: now, closedAt: now, tags: [], lane: '#41' }],
  timers: [{ rule: '每日检查', lane: '#42', key: 'release-check', about: '一小时后复查发布结果', at: new Date(Date.now() + 3600_000).toISOString() }],
  sources: [{ id: 'local', name: '本机来源', events: 12 }],
  lines: [
    { id: '每日检查', name: '每日检查', group: '每日检查', tags: ['发布'], agent: 'codex', source: 'schedule', types: [], every: '每天 09:00', next: new Date(Date.now() + 3600_000).toISOString(), totals: { running: 1, queued: 0, retrying: 0, unknown: 0, done: 8, doneToday: 2, nothing: 0, attention: 1, usage: { input: 500000, output: 100000, cost: 4.2 } }, paused: null, skippedAt: null },
    { id: '事件响应', name: '事件响应', group: '事件响应', tags: [], agent: 'codex', source: 'local', types: ['feedback.new'], every: null, next: null, totals: { running: 0, queued: 1, retrying: 0, unknown: 0, done: 4, doneToday: 1, nothing: 1, attention: 0, usage: { input: 300000, output: 80000, cost: 4.22 } }, paused: null, skippedAt: null },
  ],
  pauses: [],
  skipped: [],
  elsewhere: [{ id: '外部报告', name: '外部报告', source: 'local', agent: 'codex', cron: '0 18 * * *', every: '每天 18:00', next: new Date(Date.now() + 7200_000).toISOString(), where: '外部应用' }],
  agents: [
    { id: 'codex', name: 'Codex', use: 'codex', worker: 'worker-1', seenAt: now, online: true, totals: { running: 1, queued: 1, retrying: 0, unknown: 0, done: 12, doneToday: 3, nothing: 1, attention: 1, usage: { input: 800000, output: 180000, cost: 8.42 } }, limited: null },
    { id: 'backup', name: '备用 Agent', use: 'command', worker: 'worker-1', program: 'node', seenAt: now, online: false, totals: { running: 0, queued: 0, retrying: 0, unknown: 0, done: 0, doneToday: 0, nothing: 0, attention: 0, usage: { input: 0, output: 0, cost: 0 } }, limited: null },
  ],
  channels: [{ id: 'desktop', name: '桌面通知', seenAt: now, online: true }],
  runs: [
    { id: 143, rule: '每日检查', tags: ['发布'], agent: 'codex', state: 'claimed', attempts: 0, createdAt: now, claimedAt: now, finishedAt: null, notBefore: null, summary: '', error: '', link: '', session: null, usage: null, stopping: false, manual: false, events: [{ source: 'schedule', type: 'schedule.tick', subject: '#42', summary: '定时触发', link: null }] },
    { id: 142, rule: '事件响应', tags: [], agent: 'codex', state: 'queued', attempts: 0, createdAt: now, claimedAt: null, finishedAt: null, notBefore: null, summary: '', error: '', link: '', session: null, usage: null, stopping: false, manual: false, events: [] },
    { id: 141, rule: '每日检查', tags: ['发布'], agent: 'codex', state: 'done', attempts: 0, createdAt: new Date(Date.now() - 3600_000).toISOString(), claimedAt: new Date(Date.now() - 3600_000).toISOString(), finishedAt: new Date(Date.now() - 3000_000).toISOString(), notBefore: null, summary: '发布检查完成', error: '', link: '', session: null, usage: { input: 1200, output: 300, cached: 400, cost: 0.12 }, stopping: false, manual: false, events: [] },
  ],
  hasMore: false,
  nextBefore: null,
  blocked: [],
  unrouted: [],
};

const hub = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const url = new URL(req.url, 'http://local');
  res.setHeader('content-type', 'application/json');
  if (url.pathname === '/healthz') return res.end(JSON.stringify({ ok: true, commit: 'e2e-fixture' }));
  if (url.pathname === '/v1/state') return res.end(JSON.stringify(state));
  if (url.pathname === '/v1/stream') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.flushHeaders();
    return;
  }
  if (decodeURIComponent(url.pathname) === '/v1/rules/事件响应/pause') {
    const line = state.lines.find(line => line.id === '事件响应');
    line.paused = { name: line.name, by: 'owner', reason: '测试', since: now, until: null, skipped: {
      count: 1, events: [{ id: 55, type: 'feedback.new', source: 'local', summary: '待补跑反馈', rules: [line.name], receivedAt: now }],
    } };
    return res.end(JSON.stringify({ changed: true, paused: line.paused }));
  }
  if (decodeURIComponent(url.pathname) === '/v1/rules/事件响应/resume') {
    const line = state.lines.find(line => line.id === '事件响应');
    const paused = line.paused;
    line.paused = null;
    return res.end(JSON.stringify({ changed: true, paused }));
  }
  if (decodeURIComponent(url.pathname) === '/v1/rules/事件响应/replay') {
    if (JSON.parse(body).since !== now) { res.statusCode = 400; return res.end(JSON.stringify({ error: '补跑起点错误' })); }
    return res.end(JSON.stringify({ events: [55], runs: [201] }));
  }
  if (url.pathname === '/v1/events' && req.method === 'POST') return res.end(JSON.stringify({ event: 123, routed: ['每日检查'], paused: [] }));
  if (url.pathname === '/v1/events/123') return res.end(JSON.stringify({ event: 123, routed: ['每日检查'], paused: [], runs: [] }));
  if (url.pathname === '/v1/cards/101/answer') {
    const card = state.cards.shift();
    state.totals.attention = state.cards.length;
    if (card) state.recentCards.unshift({ ...card, state: 'done', choice: 1, answer: body, by: '本人', result: '生产', decidedAt: now, closedAt: now });
    return res.end(JSON.stringify({ ok: true }));
  }
  return res.end(JSON.stringify({ ok: true }));
});
hub.listen(0, '127.0.0.1');
await once(hub, 'listening');
const hubUrl = `http://127.0.0.1:${hub.address().port}`;
await writeFile(path.join(home, 'config.json'), JSON.stringify({
  url: hubUrl, owner: 'e2e-owner', source: { name: 'local', key: 'e2e-source' },
  hub: { listen: hubUrl.replace('http://', '') }, worker: { name: 'worker-1', key: 'e2e-worker' },
  channels: { hook: { use: 'webhook', key: 'e2e-channel', url: 'https://example.invalid/test-webhook' } },
}));
const rules = {
  timezone: 'Asia/Shanghai', sources: { local: { name: '本机' } },
  agents: {
    codex: { name: 'Codex', worker: 'worker-1', use: 'codex', access: 'edit' },
    bound: { name: '原会话', worker: 'worker-1', use: 'codex-thread', command: ['f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0'], maxActive: 1 },
  },
  channels: { desktop: { name: '桌面通知' } },
  rules: [
    { name: '每日检查', when: { cron: '*/15 * * * *' }, to: 'codex', cwd: home, prompt: '检查发布状态', tags: ['发布'] },
    { name: '原会话续跑', when: { cron: '0 9 * * *' }, to: 'bound', cwd: home, prompt: '接续', group: 'codex-thread-f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0' },
  ],
};
await writeFile(path.join(home, 'rules.json'), JSON.stringify(rules, null, 2));
const codexHome = path.join(home, 'codex');
await mkdir(codexHome);
await writeFile(path.join(codexHome, 'models_cache.json'), JSON.stringify({ models: [] }));
const child = spawn(process.execPath, [path.join(root, 'server.mjs')], { cwd: root, env: { ...process.env, AGENT_AUTOLOOP_HOME: home, AGENT_AUTOLOOP_APP: app, CODEX_HOME: codexHome, WORKBENCH_PORT: '3391' }, stdio: ['ignore', 'pipe', 'pipe'] });
let output = '';
child.stdout.on('data', (chunk) => { output += chunk; process.stdout.write(chunk); });
child.stderr.on('data', (chunk) => process.stderr.write(chunk));
const cleanup = async () => { if (child.exitCode === null) child.kill(); hub.closeAllConnections(); await new Promise((resolve) => hub.close(resolve)); await rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); };
process.on('SIGTERM', cleanup);
process.on('SIGINT', cleanup);
await once(child.stdout, 'data');
console.log('E2E fixture ready');
