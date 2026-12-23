// Verify the packaged V2 executable starts its own server, renders, saves a task, sends an event, and shuts down.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, realpath, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const executable = process.env.WORKBENCH_DESKTOP_EXE;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const engine = path.resolve(process.env.AGENT_AUTOLOOP_APP || path.join(root, '..', 'app'));
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(check, message, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { try { const result = await check(); if (result) return result; } catch {} await delay(100); }
  throw new Error(message);
}

test('packaged desktop starts, renders V2, saves a task, sends an event, and closes its local service', { skip: !executable, timeout: 120000 }, async () => {
  const temp = await mkdtemp(path.join(await realpath(tmpdir()), 'workbench-desktop-'));
  const home = path.join(temp, 'home');
  await mkdir(home);
  const requests = [];
  const state = {
    seq: 1, now: new Date().toISOString(), timezone: 'Asia/Shanghai',
    totals: { running: 0, queued: 0, retrying: 0, unknown: 0, done: 0, doneToday: 0, nothing: 0, attention: 0, usage: { input: 0, output: 0, cost: 0 } },
    spending: { today: { rounds: 0, tokens: 0, cached: 0, cost: 0, missingTokens: 0, missingCost: 0 }, week: { rounds: 0, tokens: 0, cached: 0, cost: 0, missingTokens: 0, missingCost: 0 } },
    cards: [], recentCards: [], runs: [], lines: [], timers: [], elsewhere: [], skipped: [], pauses: [], agents: [], channels: [], sources: [], blocked: [], unrouted: [], hasMore: false, nextBefore: null,
  };
  const hub = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({ url: req.url, auth: req.headers.authorization, body });
    res.setHeader('content-type', 'application/json');
    if (req.url.startsWith('/v1/stream')) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.flushHeaders(); return; }
    if (req.url === '/healthz') return res.end(JSON.stringify({ ok: true, commit: 'test' }));
    if (req.url.startsWith('/v1/state')) return res.end(JSON.stringify(state));
    if (req.url === '/v1/events') return res.end(JSON.stringify({ event: 1, routed: [], paused: [] }));
    if (req.url === '/v1/events/1') return res.end(JSON.stringify({ event: 1, routed: [], paused: [], runs: [] }));
    return res.end(JSON.stringify({ ok: true, routed: [] }));
  });
  let child, page, base;
  try {
    hub.listen(0, '127.0.0.1');
    await once(hub, 'listening');
    await writeFile(path.join(home, 'config.json'), JSON.stringify({ url: `http://127.0.0.1:${hub.address().port}`, owner: 'test-owner', source: { name: 'local', key: 'test-source' }, channels: {
      hook: { use: 'webhook', url: 'https://example.invalid/secret-webhook', key: 'test-hook' },
    } }));
    await writeFile(path.join(home, 'rules.json'), await readFile(path.join(engine, 'tests', 'rules.fixture.json')));
    const env = { ...process.env, AGENT_AUTOLOOP_HOME: home, AGENT_AUTOLOOP_APP: engine, WORKBENCH_USER_DATA: path.join(temp, 'profile') };
    if (process.env.WORKBENCH_TEST_NO_SYSTEM_NODE === '1') { env.PATH = path.join(process.env.SystemRoot, 'System32'); delete env.AGENT_AUTOLOOP_NODE; }
    child = spawn(executable, ['--remote-debugging-port=0'], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let logs = '';
    child.stdout.on('data', (chunk) => { logs += chunk; });
    child.stderr.on('data', (chunk) => { logs += chunk; });
    const debug = await waitFor(() => logs.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/), 'desktop debugging endpoint did not start');
    const port = debug[1];
    const target = await waitFor(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((item) => item.type === 'page' && item.url.startsWith('http://127.0.0.1:')), 'desktop window did not load');
    page = new WebSocket(target.webSocketDebuggerUrl);
    await once(page, 'open');
    let id = 0;
    const pending = new Map(), errors = [];
    page.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
      if (message.id && pending.has(message.id)) { pending.get(message.id)(message); pending.delete(message.id); }
    });
    const call = (method, params = {}) => new Promise((resolve) => { const next = ++id; pending.set(next, resolve); page.send(JSON.stringify({ id: next, method, params })); });
    await call('Runtime.enable');
    const evaluate = async (expression) => {
      const message = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (message.result?.exceptionDetails) throw new Error(message.result.exceptionDetails.text);
      return message.result?.result?.value;
    };
    await waitFor(() => evaluate("document.querySelector('.connection-status')?.textContent.includes('中台已连接')"), 'V2 dashboard did not connect');
    if (process.env.WORKBENCH_TEST_NO_SYSTEM_NODE === '1') assert.equal(await stat(path.join(temp, 'profile', 'runtime', 'v24.16.0', 'node.exe')).then((value) => value.isFile(), () => false), true);
    base = await evaluate('location.origin');
    assert.equal(await evaluate('typeof window.require'), 'undefined');
    assert.equal(await evaluate('typeof window.workbench?.chooseDirectory'), 'function');
    assert.equal(await evaluate('typeof window.workbench?.chooseFile'), 'function');

    await evaluate("window.location.hash='#/tasks/new'");
    await waitFor(() => evaluate("!!document.querySelector('[name=name]')"), 'V2 task form did not open');
    if (process.platform === 'win32' && process.env.WORKBENCH_VERIFY_CHOOSER === '1') {
      await evaluate("window.__chooser='pending'; [...document.querySelectorAll('button')].find(button=>button.textContent.includes('选择文件夹')).click(); true");
      const script = `Add-Type @'\nusing System; using System.Text; using System.Runtime.InteropServices;\npublic static class FolderDialogTest {\n  delegate bool EnumCallback(IntPtr h, IntPtr l);\n  [DllImport("user32.dll")] static extern bool EnumWindows(EnumCallback callback, IntPtr l);\n  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);\n  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);\n  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint msg, IntPtr wParam, IntPtr lParam);\n  public static bool CloseFor(uint target) { bool closed=false; EnumWindows((h,l)=>{ uint pid; GetWindowThreadProcessId(h,out pid); var title=new StringBuilder(256); GetWindowText(h,title,256); if(pid==target && title.ToString().Contains("选择文件夹")) { PostMessage(h,0x10,IntPtr.Zero,IntPtr.Zero); closed=true; } return true; },IntPtr.Zero); return closed; }\n}\n'@\nfor($i=0; $i -lt 60; $i++){ if([FolderDialogTest]::CloseFor(${child.pid})){exit 0}; Start-Sleep -Milliseconds 150 }; exit 1`;
      const closed = spawnSync(path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, encoding: 'utf8', timeout: 15000 });
      assert.equal(closed.status, 0, `folder chooser was not displayed: ${closed.stderr}`);
    }
    await evaluate(`window.confirm=()=>true;for(const [name,value] of Object.entries({name:'桌面测试任务',prompt:'完成测试',cwd:${JSON.stringify(home)}})){const input=document.querySelector('[name='+name+']');const proto=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}true`);
    await delay(150);
    await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='保存任务').click();true");
    const rules = await waitFor(async () => { const value = JSON.parse(await readFile(path.join(home, 'rules.json'), 'utf8')); return value.rules.find((rule) => rule.name === '桌面测试任务') ? value : null; }, 'V2 task was not saved').catch(async (error) => { throw new Error(`${error.message}: ${await evaluate('document.body.innerText')}`); });
    const task = rules.rules.find((rule) => rule.name === '桌面测试任务');
    assert.equal(task.prompt, '完成测试');
    assert.equal(task.cwd, home);

    await waitFor(() => evaluate("location.hash.startsWith('#/tasks?selected=')"), 'first task editor did not finish saving');
    await writeFile(path.join(home, 'rules.json'), JSON.stringify({ sources: {}, agents: rules.agents, channels: {}, rules: [], elsewhere: [] }));
    await evaluate("localStorage.removeItem('workbench.task-draft:new')");
    // Reopen the app after the test edits the file externally, so this scenario starts with a fresh config snapshot.
    await evaluate("window.location.replace('/?fixture=no-sources#/tasks/new');true");
    await waitFor(() => evaluate("!!document.querySelector('[name=name]')"), 'scheduled task form did not open');
    await evaluate(`for(const [name,value] of Object.entries({name:'无来源定时任务',prompt:'完成测试',cwd:${JSON.stringify(home)}})){const input=document.querySelector('[name='+name+']');const proto=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}const trigger=document.querySelector('[name=trigger]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(trigger,'daily');trigger.dispatchEvent(new Event('change',{bubbles:true}));true`);
    await delay(150);
    await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='保存任务').click();true");
    const scheduled = await waitFor(async () => { const value = JSON.parse(await readFile(path.join(home, 'rules.json'), 'utf8')); return value.rules.find((rule) => rule.name === '无来源定时任务') ? value : null; }, 'scheduled task was not saved').catch(async (error) => { throw new Error(`${error.message}: ${await evaluate('document.body.innerText')}`); });
    assert.equal(scheduled.rules[0].when.cron, '0 9 * * *');

    await evaluate("window.location.hash='#/settings/connection'");
    await waitFor(() => evaluate("[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='编辑本机连接')"), 'connection settings did not open');
    await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='编辑本机连接').click();true");
    await waitFor(() => evaluate("!!document.querySelector('#tree-editor input[value=\"https://example.invalid/secret-webhook\"]')"), 'connection form did not open');
    assert.equal(await evaluate("document.querySelector('#tree-editor input[value=\"https://example.invalid/secret-webhook\"]').type"), 'password');

    await evaluate("window.location.replace('/#/settings/environment');true");
    await waitFor(() => evaluate("!!document.querySelector('.secret-list') || document.body.textContent.includes('还没有环境变量')"), 'secrets page did not load');
    await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='添加').click()");
    await waitFor(() => evaluate("!!document.querySelector('dialog[open] [name=name]')"), 'secret form did not open');
    await evaluate("for(const [name,value] of Object.entries({name:'TEST_SECRET',value:'test-value'})){const input=document.querySelector('[name='+name+']');const proto=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}true");
    await delay(150);
    await evaluate("[...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='保存').click();true");
    await waitFor(async () => (await readFile(path.join(home, 'secrets.env'), 'utf8').catch(() => '')).includes('TEST_SECRET='), 'secret was not saved');

    await evaluate("window.location.hash='#/events'");
    await waitFor(() => evaluate("!!document.querySelector('[name=type]')"), 'event form did not open');
    await evaluate("for(const [name,value] of Object.entries({type:'demo.start',id:'desktop-test'})){const input=document.querySelector('[name='+name+']');const proto=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}true");
    await delay(150);
    await evaluate("[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='发送事件').click();true");
    await waitFor(() => requests.some((request) => request.url === '/v1/events'), 'V2 event was not sent');
    const event = requests.find((request) => request.url === '/v1/events');
    assert.equal(event.auth, 'Bearer test-source');
    assert.equal(JSON.parse(event.body).id, 'desktop-test');
    assert.deepEqual(errors, []);
    page.send(JSON.stringify({ id: ++id, method: 'Page.close' }));
    await waitFor(() => child.exitCode !== null || child.signalCode !== null, 'desktop process did not exit');
    await waitFor(async () => !(await fetch(base).then(() => true, () => false)), 'desktop left its workbench service running');
  } finally {
    page?.close();
    if (child && child.exitCode === null && child.signalCode === null) { child.kill(); await once(child, 'exit').catch(() => {}); }
    hub.closeAllConnections();
    await new Promise((resolve) => hub.close(resolve));
    await rm(temp, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  }
});
