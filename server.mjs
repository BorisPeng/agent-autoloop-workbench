import http from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import { Readable } from 'node:stream';
import { parseEnv } from 'node:util';
import { isDeepStrictEqual } from 'node:util';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { atomicWrite, FileConflict } from './atomic-write.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const home = path.resolve(process.env.AGENT_AUTOLOOP_HOME || (existsSync(path.join(root, '..', 'config.json')) ? path.join(root, '..') : path.join(homedir(), '.agent-autoloop')));
const app = path.resolve(process.env.AGENT_AUTOLOOP_APP || path.join(root, '..', 'app'));
const rulesFile = path.resolve(process.env.AGENT_AUTOLOOP_RULES || path.join(home, 'rules.json'));
const cli = path.join(app, 'bin', 'agent-autoloop.ts');
const token = randomBytes(32).toString('hex');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const settings = { config: path.join(home, 'config.json'), secrets: path.join(home, 'secrets.env') };
const commands = new Set(['help','--version','status','why','answer','resolve','doctor','check','rules','pause','resume','run','emit','tell','ask','stop','key','add','backup','restore','update','uninstall','service','init','join','conformance','wakeups']);
const contentTypes = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const jobs = new Map();
let managed = null;

function json(res, code, value) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(JSON.stringify(value));
}
async function body(req) {
  let value = '';
  for await (const part of req) { value += part; if (value.length > 1024 * 1024) throw new Error('请求内容太大'); }
  return JSON.parse(value || '{}');
}
async function config() { return JSON.parse(await readFile(path.join(home, 'config.json'), 'utf8')); }
const hubUrl = (base, endpoint) => base.replace(/\/$/, '') + endpoint;
async function hub(method, endpoint, data, source = false, sourceKey) {
  const c = await config();
  const key = source ? (sourceKey || c.source?.key) : c.owner;
  if (!key) throw new Error(source ? '本机没有来源密钥' : '本机没有本人密钥');
  const response = await fetch(hubUrl(c.url, endpoint), { method, headers: { authorization: `Bearer ${key}`, ...(data !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(data !== undefined ? { body: JSON.stringify(data) } : {}), signal: AbortSignal.timeout(12000) });
  const text = await response.text();
  let value; try { value = JSON.parse(text); } catch { value = { error: text || `中台返回 ${response.status}` }; }
  if (!response.ok) { const error=new Error(value.error || `中台返回 ${response.status}`); error.status=response.status; throw error; }
  return value;
}
async function capabilities() {
  const {parseRules}=await import(pathToFileURL(path.join(app,'protocol','rules.ts')).href);
  const check=change=>{const sample={sources:{local:{name:'本机'}},agents:{agent:{name:'测试',worker:'worker',use:'codex'}},channels:{desktop:{name:'桌面'}},rules:[{name:'测试',when:{source:'local',types:['test.start']},to:'agent',cwd:'~/work',prompt:'测试'}],elsewhere:[]};change(sample);try{parseRules(JSON.stringify(sample),Date.now(),'Asia/Shanghai');return true;}catch{return false;}};
  let client='',query='',delivery='';try{client=await readFile(path.join(app,'protocol','client.ts'),'utf8');}catch{}try{query=await readFile(path.join(app,'kernel','query.ts'),'utf8');}catch{}
  const deliveryDir=existsSync(path.join(home,'plugins','delivery','agent.ts'))?path.join(home,'plugins','delivery'):path.join(app,'plugins','delivery');
  try{delivery=await readFile(path.join(deliveryDir,'run.ts'),'utf8');}catch{}
  const deliveryOptions=Object.fromEntries(['auto-merge','review-by-agent','risk-command','review-policy','review-status','toolkit','progress-command','notify-command'].map(key=>[key,new RegExp(`(?:["']${key}["']|\\b${key}\\b)\\s*:`).test(delivery)]));
  const agentFallback=check(x=>{x.agents.other={...x.agents.agent};x.agents.agent.fallback='other';});
  const codexAdapter=await readFile(path.join(app,'plugins','codex','agent.ts'),'utf8').catch(()=>'');
  return {agentFallback,doneRequiresReceipt:check(x=>x.rules[0].doneRequiresReceipt=true),ruleTags:check(x=>x.rules[0].tags=['test']),codexThread:agentFallback&&codexAdapter.includes('limitedUntil'),wakeups:existsSync(path.join(app,'cli','wakeups.ts')),ruleTitle:check(x=>x.rules[0].title='task-{id}'),ruleMaxActive:check(x=>x.rules[0].maxActive=1),agentMaxActive:check(x=>x.agents.agent.maxActive=1),agentTier:check(x=>x.agents.agent.tier='priority'),defaultChannels:check(x=>x.defaultChannels=['desktop']),elsewhereModel:check(x=>x.elsewhere.push({name:'外部任务',source:'local',to:'agent',cron:'0 9 * * *',where:'外部',model:'test',effort:'high'})),zcode:existsSync(path.join(home,'plugins','zcode','agent.ts'))||existsSync(path.join(app,'plugins','zcode','agent.ts')),delivery:existsSync(path.join(deliveryDir,'agent.ts')),deliveryOptions,history:existsSync(path.join(app,'cli','runs.ts')),replay:/\breplay\s*:/.test(client),eventOutcome:/\beventOutcome\b/.test(query)};
}
async function installThreadPlugin(rules) {
  const pinned=rules.rules.map(rule=>rules.agents[rule.to]).filter(agent=>agent?.use==='codex-thread');
  if (!pinned.length) return;
  const c=await config();
  if (!c.hub || !c.worker || pinned.some(agent=>agent.worker!==c.worker.name))
    throw new Error('指定会话需要由本机中台和本机接单程序运行');
  if (!(await capabilities()).codexThread) throw new Error('请先更新 Agent Autoloop 中台');
  if (pinned.some(agent=>agent.fallback)||Object.values(rules.agents).some(agent=>rules.agents[agent.fallback]?.use==='codex-thread'))
    throw new Error('指定会话的 Agent 不能参与替补');
  const folder=path.join(home,'plugins','codex-thread');
  const adapter=pathToFileURL(path.join(app,'plugins','codex','agent.ts')).href;
  const template=await readFile(path.join(root,'plugins','codex-thread','agent.ts'),'utf8');
  const content=template.replace("'__WORKBENCH_CODEX_ADAPTER__'",JSON.stringify(adapter));
  await mkdir(folder,{recursive:true});
  const file=path.join(folder,'agent.ts');
  await writeFile(file,content,{flag:'wx'}).catch(error=>{if(error.code!=='EEXIST')throw error;});
  if (await readFile(file,'utf8')!==content) throw new Error('数据目录中已有不同的 codex-thread 插件');
}
function checkCommand(args, input) {
  if (!Array.isArray(args) || !args.length || !commands.has(args[0]) || args.some(x => typeof x !== 'string' || x.length > 10000) || typeof input !== 'string') throw new Error('命令参数无效');
}
function createJob(command) {
  const job = { id: randomBytes(16).toString('hex'), command, startedAt: new Date().toISOString(), done: false, code: null, output: '', truncated: false };
  jobs.set(job.id, job);
  for (const [id, old] of jobs) { if (jobs.size <= 20) break; if (old.done) jobs.delete(id); }
  return job;
}
function runCli(args, input = '') {
  checkCommand(args, input);
  const job = createJob(args[0]);
  const child = spawn(process.execPath, [cli, ...args], { cwd: app, env: { ...process.env, AGENT_AUTOLOOP_HOME: home, AGENT_AUTOLOOP_RULES: rulesFile }, windowsHide: true, shell: false });
  const stdout = new StringDecoder('utf8'), stderr = new StringDecoder('utf8');
  const collect = (text) => {
    const remaining = 500000 - job.output.length;
    if (remaining > 0) job.output += text.slice(0, remaining);
    if (text.length > remaining) job.truncated = true;
  };
  child.stdout.on('data', chunk => collect(stdout.write(chunk)));
  child.stderr.on('data', chunk => collect(stderr.write(chunk)));
  child.on('error', error => { job.error = error.message; });
  child.on('close', code => { collect(stdout.end()); collect(stderr.end()); job.code = code; job.done = true; });
  child.stdin.on('error', () => {});
  child.stdin.end(input);
  return job;
}
function runtimeView() {
  if (!managed) return { state: 'stopped', output: '' };
  const { child, output, startedAt, code } = managed;
  return { state: child.exitCode === null && child.signalCode === null ? 'running' : 'stopped', pid: child.pid, startedAt, code, output };
}
function startRuntime() {
  if (managed && managed.child.exitCode === null && managed.child.signalCode === null) throw new Error('工作台启动的中台已经在运行');
  const child = spawn(process.execPath, [cli, 'up'], { cwd: app, env: { ...process.env, AGENT_AUTOLOOP_HOME: home, AGENT_AUTOLOOP_RULES: rulesFile }, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
  const entry = { child, output: '', startedAt: new Date().toISOString(), code: null }; managed = entry;
  const stdout = new StringDecoder('utf8'), stderr = new StringDecoder('utf8');
  const collect = text => { entry.output = (entry.output + text).slice(-50000); };
  child.stdout.on('data', chunk => collect(stdout.write(chunk))); child.stderr.on('data', chunk => collect(stderr.write(chunk)));
  child.on('error', error => collect(error.message));
  child.on('close', code => { collect(stdout.end()); collect(stderr.end()); entry.code = code; });
  return runtimeView();
}
async function validateRules(text) {
  const { parseRules } = await import(pathToFileURL(path.join(app, 'protocol', 'rules.ts')).href);
  return parseRules(text, Date.now(), Intl.DateTimeFormat().resolvedOptions().timeZone);
}
async function waitForRules(after, expected) {
  const c = await config();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(hubUrl(c.url, `/v1/stream?after=${after}`), {
      headers: { authorization: `Bearer ${c.owner}` },
      signal: controller.signal,
    });
    if (!response.ok || !response.body) throw new Error('无法确认中台已载入规则');
    let buffer = '';
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\n\n')) !== -1) {
        const line = buffer.slice(0, end).split('\n').find(line => line.startsWith('data: '));
        buffer = buffer.slice(end + 2);
        if (!line) continue;
        const fact = JSON.parse(line.slice(6));
        if (fact.type === 'rules' && fact.changes.some(change =>
          change.table === 'config' && String(change.key) === 'rules' && isDeepStrictEqual(change.row?.value, expected)
        )) return;
      }
    }
    throw new Error('无法确认中台已载入规则');
  } catch (error) {
    if (controller.signal.aborted) throw new Error('等待中台载入规则超时，可在任务列表手动运行');
    throw error;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
async function settingsText(name) {
  try { return await readFile(settings[name], 'utf8'); }
  catch (error) { if (name === 'secrets' && error.code === 'ENOENT') return ''; throw error; }
}
async function validateSettings(name, text) {
  if (name === 'secrets') return;
  let value;
  try { value = JSON.parse(text); } catch { throw new Error('配置不是有效的 JSON'); }
  if (!value || typeof value !== 'object' || Array.isArray(value) || typeof value.url !== 'string') throw new Error('配置必须包含中台地址 url');
  let url; try { url = new URL(value.url); } catch { throw new Error('中台地址 url 无效'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('中台地址必须使用 HTTP 或 HTTPS');
  if (value.hub !== undefined) {
    if (!value.hub || typeof value.hub !== 'object' || typeof value.hub.listen !== 'string') throw new Error('hub.listen 必须是主机和端口');
    const { parseListen } = await import(pathToFileURL(path.join(app, 'host', 'config.ts')).href);
    parseListen(value.hub.listen);
  }
  if (value.worker !== undefined && (!value.worker || typeof value.worker !== 'object' || typeof value.worker.name !== 'string' || typeof value.worker.key !== 'string')) throw new Error('worker 必须包含 name 和 key');
  if (value.source !== undefined && (!value.source || typeof value.source !== 'object' || typeof value.source.name !== 'string' || typeof value.source.key !== 'string')) throw new Error('source 必须包含 name 和 key');
  if (value.channels !== undefined && (!value.channels || typeof value.channels !== 'object' || Array.isArray(value.channels))) throw new Error('channels 必须是对象');
}
function removeEnvName(text, name) {
  const lines = text.match(/[^\n]*(?:\n|$)/g)?.filter(Boolean) ?? [];
  let quote = '', removing = false, result = '';
  for (const line of lines) {
    if (quote) { if (!removing) result += line; if (line.includes(quote)) { quote = ''; removing = false; } continue; }
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*([^\r\n]*)/.exec(line);
    if (!match) { result += line; continue; }
    removing = match[1] === name;
    const value = match[2].trimStart(), first = value[0];
    if (["'", '"', '`'].includes(first) && !value.slice(1).includes(first)) quote = first;
    if (!removing) result += line;
    if (!quote) removing = false;
  }
  return result;
}
function encodeEnvValue(value) {
  if (typeof value !== 'string' || value.includes('\0')) throw new Error('密钥内容无效');
  const candidates = ["'", '"', '`'].filter(q => !value.includes(q)).map(q => `${q}${value}${q}`);
  if (!/[\r\n]/.test(value)) candidates.push(value);
  for (const encoded of candidates) if (parseEnv(`WORKBENCH_VALUE=${encoded}\n`).WORKBENCH_VALUE === value) return encoded;
  throw new Error('该内容无法安全写入环境变量，请更换凭据或使用来源程序自己的凭据管理方式');
}
function changeEnv(text, name, action, value) {
  if (typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new Error('名称只能包含英文字母、数字和下划线，且不能以数字开头');
  if (!['set','remove'].includes(action)) throw new Error('不支持此操作');
  const before = parseEnv(text), stripped = removeEnvName(text, name), after = parseEnv(stripped);
  for (const [key, old] of Object.entries(before)) if (key !== name && after[key] !== old) throw new Error('现有环境文件的格式无法安全修改，原文件未更改');
  for (const key of Object.keys(after)) if (key !== name && !Object.hasOwn(before,key)) throw new Error('现有环境文件的格式无法安全修改，原文件未更改');
  if (Object.hasOwn(after, name)) throw new Error('无法安全移除原有项目，原文件未更改');
  const result = action === 'set' ? `${stripped}${stripped && !stripped.endsWith('\n')?'\n':''}${name}=${encodeEnvValue(value)}\n` : stripped;
  if (action === 'set' && parseEnv(result)[name] !== value) throw new Error('无法保存这个值，原文件未更改');
  return result;
}

const server = http.createServer(async (req, res) => {
  try {
    const address = server.address();
    if (req.headers.host !== `127.0.0.1:${address.port}`) return json(res, 403, { error: '仅允许本机访问' });
    const url = new URL(req.url, `http://${req.headers.host}`);
    if (req.method === 'GET' && url.pathname === '/') {
      const v2 = path.join(root, 'public', 'v2', 'index.html');
      const legacy = url.searchParams.get('legacy') === '1';
      const index = !legacy && existsSync(v2) ? v2 : path.join(root, 'public', 'index.html');
      const html = (await readFile(index, 'utf8')).replace('__WORKBENCH_TOKEN__', token);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff' }); return res.end(html);
    }
    if (req.method === 'GET' && (url.pathname.startsWith('/v2/') || ['/app.js','/forms.js','/style.css'].includes(url.pathname))) {
      const publicRoot = path.join(root, 'public');
      const relative = url.pathname.slice(1);
      const file = path.resolve(publicRoot, relative);
      if (!file.startsWith(publicRoot + path.sep)) return json(res, 403, { error: '路径无效' });
      const asset = await readFile(file).catch(error => {
        if (['ENOENT','ENOTDIR','EISDIR'].includes(error.code)) return null;
        throw error;
      });
      if (asset === null) return json(res, 404, { error: '没有这个资源' });
      res.writeHead(200, { 'content-type': contentTypes[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); return res.end(asset);
    }
    if (!url.pathname.startsWith('/api/') || req.headers['x-workbench-token'] !== token || (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`)) return json(res, 403, { error: '请求未授权' });
    if (req.method === 'GET' && url.pathname === '/api/info') {
      let localVersion=null,localCommit=null;try{const version=await import(pathToFileURL(path.join(app,'host','version.ts')).href);localVersion=version.versionLine(app);localCommit=version.commitOf(app);}catch{}
      return json(res, 200, { home, app, rulesFile, node: process.execPath, cli, localVersion, localCommit });
    }
    if (req.method === 'GET' && url.pathname === '/api/health') {
      const c=await config(),response=await fetch(hubUrl(c.url,'/healthz'),{signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw new Error(`中台返回 ${response.status}`);
      const health=await response.json();return json(res,200,{ok:health.ok===true,commit:typeof health.commit==='string'?health.commit:null});
    }
    if (req.method === 'GET' && url.pathname === '/api/capabilities') return json(res,200,await capabilities());
    if (req.method === 'GET' && url.pathname === '/api/local-worker') {
      const c=await config();
      return json(res,200,{name:c.hub?c.worker?.name??null:null});
    }
    if (req.method === 'GET' && url.pathname === '/api/models') {
      try {
        const codexHome = process.env.CODEX_HOME || path.join(homedir(), '.codex');
        const cache = JSON.parse(await readFile(path.join(codexHome, 'models_cache.json'), 'utf8'));
        const models = (Array.isArray(cache.models) ? cache.models : []).filter(m => m && m.visibility === 'list' && typeof m.slug === 'string').map(m => ({ id: m.slug, name: typeof m.display_name === 'string' ? m.display_name : m.slug, efforts: (Array.isArray(m.supported_reasoning_levels) ? m.supported_reasoning_levels : []).map(e => e.effort).filter(e => typeof e === 'string') }));
        return json(res, 200, { models });
      } catch { return json(res, 200, { models: [] }); }
    }
    if (req.method === 'GET' && url.pathname === '/api/runtime') return json(res, 200, runtimeView());
    if (req.method === 'POST' && url.pathname === '/api/runtime') {
      const { action } = await body(req);
      if (action === 'start') return json(res, 200, startRuntime());
      if (action === 'stop') {
        if (!managed || managed.child.exitCode !== null || managed.child.signalCode !== null) throw new Error('没有由工作台启动的进程');
        managed.child.kill(); return json(res, 200, { ok: true });
      }
      throw new Error('不支持此操作');
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      const before = url.searchParams.get('before');
      if (before && !/^\d+$/.test(before)) throw new Error('页码无效');
      return json(res, 200, await hub('GET', `/v1/state${before ? `?before=${before}` : ''}`));
    }
    if (req.method === 'GET' && url.pathname === '/api/stream') {
      const after = url.searchParams.get('after') || '0';
      if (!/^\d+$/.test(after) || !Number.isSafeInteger(Number(after))) throw new Error('日志序号无效');
      const c = await config(); if (!c.owner) throw new Error('本机没有本人密钥');
      const gone = new AbortController(); res.on('close', () => gone.abort());
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
      res.flushHeaders();
      try {
        const upstream = await fetch(hubUrl(c.url, `/v1/stream?after=${after}`), { headers: { authorization: `Bearer ${c.owner}` }, signal: gone.signal });
        if (!upstream.ok || !upstream.body) throw new Error(`中台事件流返回 ${upstream.status}`);
        Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res);
      } catch (error) {
        if (!gone.signal.aborted) res.destroy(error instanceof Error ? error : undefined);
      }
      return;
    }
    if (req.method === 'GET' && /^\/api\/why\/\d+$/.test(url.pathname)) return json(res, 200, await hub('GET', url.pathname.replace('/api/why/', '/v1/runs/') + '/why'));
    if (req.method === 'GET' && url.pathname === '/api/history') {
      const before=url.searchParams.get('before'),rule=url.searchParams.get('rule')||undefined;
      if(before&&(!/^[1-9]\d*$/.test(before)||!Number.isSafeInteger(Number(before))))throw new Error('页码无效');
      const file=path.join(app,'cli','runs.ts');if(!existsSync(file))return json(res,404,{error:'当前程序版本没有此历史查询功能'});
      const {findRuns}=await import(pathToFileURL(file).href);
      const found=await findRuns(at=>hub('GET',`/v1/state${at===undefined?'':`?before=${at}`}`),{rule,before:before?Number(before):undefined});
      return json(res,200,{runs:found.runs,before:found.more});
    }
    if (req.method === 'POST' && url.pathname === '/api/event-outcome') {
      const {id,sourceKey}=await body(req);if(!Number.isSafeInteger(id)||id<=0)throw new Error('事件编号无效');
      if(sourceKey!==undefined&&(typeof sourceKey!=='string'||!sourceKey.trim()))throw new Error('来源密钥无效');
      return json(res,200,await hub('GET',`/v1/events/${id}`,undefined,true,sourceKey));
    }
    if (req.method === 'GET' && url.pathname === '/api/rules') { const text = await readFile(rulesFile, 'utf8'); return json(res, 200, { text, hash: hash(text) }); }
    if (req.method === 'POST' && url.pathname === '/api/rules') {
      const data = await body(req); if (typeof data.text !== 'string') throw new Error('规则内容无效');
      const expected = await validateRules(data.text);
      const run = data.run;
      if (run !== undefined && (!data.save || typeof run !== 'string' || !expected.rules.some(rule => rule.name === run))) {
        throw new Error('请选择要保存并运行的任务');
      }
      let before, previous, runError;
      if (run) {
        const current = await readFile(rulesFile, 'utf8');
        previous = await validateRules(current).catch(() => null);
        try { before = await hub('GET', '/v1/state'); }
        catch (error) { runError = error.message; }
      }
      if (data.save) {
        await installThreadPlugin(JSON.parse(data.text));
        await atomicWrite(rulesFile, data.text, data.hash);
      }
      if (run && !runError) {
        try {
          if (!isDeepStrictEqual(expected, previous) || !before.lines.some(line => line.id === run)) await waitForRules(before.seq, expected);
          await hub('POST', `/v1/rules/${encodeURIComponent(run)}/run`, {});
        } catch (error) { runError = error.message; }
      }
      return json(res, 200, { ok: true, hash: hash(data.text), ...(runError && {runError}) });
    }
    const settingsRoute = /^\/api\/settings\/(config|secrets)$/.exec(url.pathname);
    if (settingsRoute && req.method === 'GET') { const text = await settingsText(settingsRoute[1]); return json(res, 200, { text, hash: hash(text) }); }
    if (settingsRoute && req.method === 'POST') {
      const name = settingsRoute[1], data = await body(req);
      if (typeof data.text !== 'string') throw new Error('文件内容无效');
      await validateSettings(name, data.text);
      await atomicWrite(settings[name], data.text, data.hash, {allowMissing:name==='secrets'});
      return json(res, 200, { ok: true, hash: hash(data.text) });
    }
    if (req.method === 'GET' && url.pathname === '/api/secrets') { const text=await settingsText('secrets'); return json(res,200,{ names:Object.keys(parseEnv(text)).sort(),hash:hash(text) }); }
    if (req.method === 'GET' && url.pathname === '/api/secrets/value') {
      const name=url.searchParams.get('name'),values=parseEnv(await settingsText('secrets'));
      if(!name||!Object.hasOwn(values,name))return json(res,404,{error:'没有这个环境变量'});
      return json(res,200,{name,value:values[name]});
    }
    if (req.method === 'POST' && url.pathname === '/api/secrets') {
      const data=await body(req),text=await settingsText('secrets');
      if(hash(text)!==data.hash)return json(res,409,{error:'设置已被其他程序修改，请重新打开后再试'});
      const changed=changeEnv(text,data.name,data.action,data.value);
      await atomicWrite(settings.secrets,changed,data.hash,{allowMissing:true});
      return json(res,200,{ok:true,hash:hash(changed)});
    }
    if (req.method === 'POST' && url.pathname === '/api/probe') {
      const data=await body(req); let base;
      try { base=new URL(data.url); } catch { throw new Error('测试中台地址无效'); }
      if(!['http:','https:'].includes(base.protocol)||!data.keys||!['source','worker','channel','owner'].every(key=>typeof data.keys[key]==='string'&&data.keys[key].trim())||!data.eventType||!data.answerer) throw new Error('请填写测试地址、全部测试密钥、事件类型和回答人');
      const job=createJob('协议检查');
      void (async()=>{try { const {conformance}=await import(pathToFileURL(path.join(app,'protocol','conformance.ts')).href);const result=await conformance(data.url.replace(/\/$/,''),{keys:data.keys,eventType:data.eventType,answerer:data.answerer});job.output=`检查完成：${result.checks} 项`;job.code=0; } catch(error) {job.output=error.message||String(error);job.code=1;} finally {job.done=true;}})();
      return json(res,200,{id:job.id});
    }
    if (req.method === 'POST' && url.pathname === '/api/action') {
      const { kind, id, data = {}, sourceKey } = await body(req);
      const numeric = Number.isSafeInteger(id) && id > 0;
      let endpoint;
      if (numeric && ['answer','resolve'].includes(kind)) endpoint = `/v1/cards/${id}/${kind}`;
      else if (numeric && kind === 'cancel') endpoint = `/v1/runs/${id}/cancel`;
      else if (typeof id === 'string' && id && ['pause','resume','run','replay'].includes(kind)) endpoint = `/v1/rules/${encodeURIComponent(id)}/${kind}`;
      else if (kind === 'event') endpoint = '/v1/events';
      else throw new Error('不支持此操作');
      if(sourceKey!==undefined && (kind!=='event'||typeof sourceKey!=='string'||!sourceKey.trim()))throw new Error('来源密钥无效');
      return json(res, 200, await hub('POST', endpoint, data, kind === 'event', sourceKey));
    }
    if (req.method === 'POST' && (url.pathname === '/api/cli' || url.pathname === '/api/jobs')) {
      const { args, input = '' } = await body(req);
      const job = runCli(args, input);
      if (url.pathname === '/api/jobs') return json(res, 200, { id: job.id });
      while (!job.done) await new Promise(resolve => setTimeout(resolve, 50));
      return json(res, 200, job);
    }
    if (req.method === 'GET' && url.pathname === '/api/jobs') return json(res, 200, [...jobs.values()].map(({ id, command, startedAt, done, code }) => ({ id, command, startedAt, done, code })).reverse());
    if (req.method === 'GET' && /^\/api\/jobs\/[a-f0-9]{32}$/.test(url.pathname)) {
      const job = jobs.get(url.pathname.split('/').at(-1));
      return job ? json(res, 200, job) : json(res, 404, { error: '没有这个操作记录，工作台可能已重启' });
    }
    return json(res, 404, { error: '没有这个接口' });
  } catch (error) { const status=error instanceof FileConflict?409:Number.isInteger(error.status)&&error.status>=400&&error.status<600?error.status:500;return json(res,status,{error:error.message||String(error)}); }
});

server.listen(Number(process.env.WORKBENCH_PORT || 3390), '127.0.0.1', () => console.log(`Workbench: http://127.0.0.1:${server.address().port}`));
function shutdown() { if (managed && managed.child.exitCode === null && managed.child.signalCode === null) managed.child.kill(); server.close(() => { if (process.connected) process.disconnect(); }); server.closeAllConnections(); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
if (process.env.WORKBENCH_DESKTOP === '1' && process.send) {
  process.on('message', message => { if (message === 'shutdown') shutdown(); });
}
