// Exercise the owner's complete loop through the Workbench against a real isolated hub and a deterministic local agent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, realpath, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.resolve(process.env.AGENT_AUTOLOOP_APP || path.join(root, '..', 'app'));
const bin = path.join(app, 'bin', 'agent-autoloop.ts');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function freePort() {
  const server = createServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port;
}
async function waitFor(check, message, timeout = 30000) {
  const deadline = Date.now() + timeout; let last;
  while (Date.now() < deadline) { try { last = await check(); if (last) return last; } catch {} await delay(150); }
  throw new Error(message);
}
async function stop(child) {
  if (child && child.exitCode === null && child.signalCode === null) { const exited = once(child, 'exit'); child.kill(); await exited; }
}
async function openBrowser(url, profile) {
  const candidates = [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter(Boolean);
  const binary = candidates.find(existsSync); if (!binary) return null;
  const child=spawn(binary,['--headless','--disable-gpu','--no-first-run','--disable-background-networking','--remote-debugging-port=0',`--user-data-dir=${profile}`,url],{stdio:['ignore','ignore','pipe'],windowsHide:true});
  let stderr=''; child.stderr.on('data',chunk => stderr += chunk);
  const debug=await waitFor(() => stderr.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\/[^\s]+)/), 'browser did not start');
  const targets=await (await fetch(`http://127.0.0.1:${debug[2]}/json`)).json();
  const page=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl); await once(page,'open');
  const browser=new WebSocket(debug[1]); await once(browser,'open');
  let sequence=0; const pending=new Map(), errors=[];
  page.addEventListener('message',e=>{const msg=JSON.parse(e.data);if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);if(msg.id&&pending.has(msg.id)){pending.get(msg.id)(msg);pending.delete(msg.id);}});
  const call=(method,params={})=>new Promise(resolve=>{const id=++sequence;pending.set(id,resolve);page.send(JSON.stringify({id,method,params}));});
  await call('Runtime.enable');
  const evaluate=async expression=>{const msg=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(msg.result?.exceptionDetails)throw new Error(msg.result.exceptionDetails.text);return msg.result?.result?.value;};
  return { evaluate, errors, async screenshot(file) {const result=await call('Page.captureScreenshot',{format:'png'});await writeFile(file,Buffer.from(result.result.data,'base64'));}, async close() { page.close(); browser.send(JSON.stringify({id:1,method:'Browser.close'})); browser.close(); if(child.exitCode===null&&child.signalCode===null)await once(child,'exit'); } };
}

test('real hub routes a workbench event, receives an answer and completes the follow-up', { timeout: 90000 }, async () => {
  const home = await mkdtemp(path.join(await realpath(tmpdir()), 'workbench-real-'));
  const port = await freePort();
  const env = { ...process.env, AGENT_AUTOLOOP_HOME: home, AGENT_AUTOLOOP_APP: app, WORKBENCH_PORT: '0' };
  delete env.AGENT_AUTOLOOP_RULES; delete env.AGENT_AUTOLOOP_PUBLIC_URL;
  let workbench, browser;
  try {
    const init = spawnSync(process.execPath, [bin, 'init', '--no-service', '--command', 'node', '--port', String(port)], { env, encoding: 'utf8', timeout: 30000 });
    assert.equal(init.status, 0, init.stderr);
    const configPath = path.join(home, 'config.json');
    const config = JSON.parse(await readFile(configPath, 'utf8'));
    delete config.channels; await writeFile(configPath, JSON.stringify(config));
    const agent = path.join(home, 'agent.mjs');
    await writeFile(agent, `import {readFileSync} from 'node:fs';\nconst context=readFileSync(process.env.AGENT_AUTOLOOP_CONTEXT,'utf8');\nif(context.includes('card.answered'))console.log('已根据回答完成');\nelse console.log('请决定\\n\\n\`\`\`agent-autoloop\\n'+JSON.stringify({ask:[{title:'选择颜色',text:'请选择',options:['蓝色','绿色'],key:'color'}]})+'\\n\`\`\`');\n`);
    const rulesPath = path.join(home, 'rules.json');
    const rules = JSON.parse(await readFile(rulesPath, 'utf8'));
    rules.agents.agent.command = [process.execPath, agent, '{prompt}', '{model}', '{effort}'];
    const modern=existsSync(path.join(app,'cli','runs.ts'));
    rules.agents['codex-sample']={name:'测试 Codex',worker:rules.agents.agent.worker,use:'codex',...(modern?{maxActive:2,tier:'priority'}:{})};
    const codexThread=existsSync(path.join(app,'cli','wakeups.ts'))&&(await readFile(path.join(app,'plugins','codex','agent.ts'),'utf8')).includes('limitedUntil');
    const thread='f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0';
    if(codexThread){
      const program=path.join(home,process.platform==='win32'?'test-codex.cmd':'test-codex');
      await writeFile(program,process.platform==='win32'?'@"%~dp0\hello.mjs" %*\r\n':`#!/bin/sh\nexec "${process.execPath}" "${path.join(home,'hello.mjs')}" "$@"\n`,{mode:0o700});
      await writeFile(path.join(home,'hello.mjs'),`
        const args=process.argv.slice(2), send=event=>console.log(JSON.stringify(event));
        if(args.slice(0,2).join(' ')!=='exec resume'||!args.includes(${JSON.stringify(thread)}))throw Error('wrong thread');
        send({type:'thread.started',thread_id:${JSON.stringify(thread)}});
        if(args.at(-1).includes('测试额度')){
          send({type:'turn.failed',error:{message:'You have hit your usage limit. Please try again later.'}});
          process.exitCode=1;
        } else {
          send({type:'turn.started'});
          send({type:'item.completed',item:{type:'agent_message',text:'原会话已收到消息'}});
          send({type:'turn.completed',usage:{input_tokens:77,output_tokens:5}});
        }
      `);
      rules.agents['codex-sample'].program=program;
    }
    if(process.env.WORKBENCH_EXPECT_PREVIEW==='1')rules.elsewhere.push({name:'外部测试',source:'local',to:'agent',cron:'0 9 * * *',where:'外部应用',model:'外部模型',effort:'high'});
    await writeFile(rulesPath, JSON.stringify(rules));
    const codexHome=path.join(home,'codex-cache');await mkdir(codexHome);
    await writeFile(path.join(codexHome,'models_cache.json'),JSON.stringify({models:[{slug:'model-a',display_name:'模型 A',visibility:'list',supported_reasoning_levels:[{effort:'medium'},{effort:'high'}]}]}));env.CODEX_HOME=codexHome;
    workbench = spawn(process.execPath, [path.join(root, 'server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    const [chunk] = await once(workbench.stdout, 'data'); const base = chunk.toString().trim().split(' ').at(-1);
    const html = await (await fetch(base)).text(); const token = html.match(/name="workbench-token" content="([a-f0-9]+)"/)[1];
    const headers = { 'x-workbench-token': token, 'content-type': 'application/json' };
    const runtime = async action => fetch(`${base}/api/runtime`, { method:'POST',headers,body:JSON.stringify({action}) });
    browser=await openBrowser(`${base}/?legacy=1`,path.join(home,'browser-profile'));
    if(browser) {
      await waitFor(()=>browser.evaluate("document.querySelector('#side-status')?.textContent==='中台未连接'"),'offline dashboard did not load');
      await browser.evaluate("window.__confirmations=[];window.confirm=m=>(window.__confirmations.push(m),true);document.querySelector('[data-page=tools]').click();document.querySelector('[data-action=runtime]').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('[data-action=runtime-start]')"),'runtime controls did not open');
      await browser.evaluate("document.querySelector('[data-action=runtime-start]').click()");
    } else assert.equal((await runtime('start')).status,200);
    await waitFor(async () => (await fetch(`${config.url}/healthz`)).ok, 'isolated hub did not start');
    const post = async data => { const r = await fetch(`${base}/api/action`, { method: 'POST', headers, body: JSON.stringify(data) }); const value = await r.json(); assert.equal(r.status, 200, value.error); return value; };
    const job = async args => {
      const started=await (await fetch(`${base}/api/jobs`,{method:'POST',headers,body:JSON.stringify({args})})).json();
      return waitFor(async()=>{const result=await (await fetch(`${base}/api/jobs/${started.id}`,{headers})).json();return result.done?result:null;},`job ${args[0]} did not finish`);
    };
    const state = async () => (await fetch(`${base}/api/state`, { headers })).json();
    const before = await state();
    {
      const response=await (await fetch(`${base}/api/rules`,{headers})).json();
      const data=JSON.parse(response.text);
      const name='保存后立即派发';
      data.rules.push({name,when:{source:'local',types:['workbench.test.immediate']},to:'agent',cwd:home,prompt:'立即运行'});
      const saved=await fetch(`${base}/api/rules`,{method:'POST',headers,body:JSON.stringify({text:JSON.stringify(data),hash:response.hash,save:true,run:name})});
      assert.equal(saved.status,200);
      const result=await saved.json();
      assert.equal(result.runError,undefined,result.runError);
      const run=await waitFor(async()=> (await state()).runs.find(run=>run.rule===name),'new task was saved but did not run');
      assert.equal(run.manual,true);
      const extra=await waitFor(async()=> (await state()).cards.find(card=>card.rule===name),'immediate task did not finish');
      await post({kind:'resolve',id:extra.id,data:{reason:'测试完成'}});
    }
    if(browser) {
      await browser.evaluate("document.querySelector('#dialog-close').click();document.querySelector('#refresh').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#side-status')?.textContent==='中台已连接'"),'browser did not load the dashboard');
      if(process.env.WORKBENCH_EXPECT_PREVIEW==='1'){
        await browser.evaluate("document.querySelector('[data-page=overview]').click()");
        assert.equal(await browser.evaluate("document.querySelector('#view').textContent.includes('其中缓存读取')"),true);
        await browser.evaluate("document.querySelector('[data-page=rules]').click()");assert.equal(await browser.evaluate("document.querySelector('#view').textContent.includes('外部模型 / high')"),true);
      }
      await browser.evaluate("document.querySelector('#primary').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('[name=agent]')"),'task form did not open');
      if(process.env.WORKBENCH_SCREENSHOT)await browser.screenshot(process.env.WORKBENCH_SCREENSHOT);
      await browser.evaluate(`document.querySelector('[name=name]').value='界面新任务';document.querySelector('[name=prompt]').value='完成隔离测试';document.querySelector('[name=cwd]').value=${JSON.stringify(home)};document.querySelector('[name=model]').value='__custom__';document.querySelector('[name=model]').dispatchEvent(new Event('change'));document.querySelector('[name=model_custom]').value='test-model';document.querySelector('[name=effort]').value='high';document.querySelector('#action-form').requestSubmit()`);
      const createdRules=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return r.rules.find(x=>x.name==='界面新任务')?r:null;},'task form did not save');
      const newRule=createdRules.rules.find(x=>x.name==='界面新任务');
      assert.equal(createdRules.agents[newRule.to].model,'test-model');assert.equal(createdRules.agents[newRule.to].effort,'high');
      assert.equal(createdRules.agents.agent.model,undefined);assert.equal(createdRules.rules.find(x=>x.name==='试一下').to,'agent');
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'task form did not close');
      await waitFor(()=>browser.evaluate("!!document.querySelector('[data-action=edit-task][data-id=\"界面新任务\"]')"),'new task did not appear');
      await browser.evaluate("document.querySelector('[data-action=edit-task][data-id=\"界面新任务\"]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && document.querySelector('#dialog-title').textContent==='编辑任务'"),'task edit form did not open');
      assert.equal(await browser.evaluate("document.querySelector('[name=trigger]').value"),'keep');
      await browser.evaluate("document.querySelector('[name=prompt]').value='更新后的描述';document.querySelector('#action-form').requestSubmit()");
      const editedRules=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return r.rules.find(x=>x.name==='界面新任务')?.prompt==='更新后的描述'?r:null;},'task edit did not save',5000).catch(async error=>{throw new Error(`${error.message}: ${await browser.evaluate("document.querySelector('#toast').textContent")}`);});
      assert.deepEqual(editedRules.rules.find(x=>x.name==='界面新任务').when,newRule.when);assert.equal(Object.keys(editedRules.agents).length,Object.keys(createdRules.agents).length);
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'task edit did not close');
      await browser.evaluate("document.querySelector('#primary').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && document.querySelector('#dialog-title').textContent==='新建任务'"),'second task form did not open');
      await browser.evaluate(`document.querySelector('[name=name]').value='模型选择任务';document.querySelector('[name=prompt]').value='完成测试';document.querySelector('[name=cwd]').value=${JSON.stringify(home)};document.querySelector('[name=agent]').value='codex-sample';document.querySelector('[name=agent]').dispatchEvent(new Event('change'));document.querySelector('[name=model]').value='model-a';document.querySelector('[name=model]').dispatchEvent(new Event('change'));`);
      assert.equal(await browser.evaluate("[...document.querySelector('[name=effort]').options].some(o=>o.value==='ultra')"),false);
      if(modern)await browser.evaluate("document.querySelector('[name=tier]').value='__default__';document.querySelector('[name=session_title]').value='task-{id}';document.querySelector('[name=max_active]').value='1'");
      await browser.evaluate("document.querySelector('[name=effort]').value='high';document.querySelector('[name=task_access]').value='read';document.querySelector('[name=trigger]').value='custom';document.querySelector('[name=trigger]').dispatchEvent(new Event('change'));for(const [k,v] of [['minute','15'],['hour','9'],['day','1'],['month','1'],['weekday','1'],['weekday','3'],['weekday','5']])document.querySelector(`[data-schedule=\"${k}\"][value=\"${v}\"]`).checked=true;document.querySelector('[data-schedule-relation]').value='both';document.querySelector('#action-form').requestSubmit()");
      const modelRules=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return r.rules.find(x=>x.name==='模型选择任务')?r:null;},'model choice did not save');
      const modelTask=modelRules.rules.find(x=>x.name==='模型选择任务');assert.equal(modelRules.agents[modelTask.to].model,'model-a');assert.equal(modelRules.agents[modelTask.to].effort,'high');assert.equal(modelRules.agents[modelTask.to].access,'read');assert.equal(modelRules.agents['codex-sample'].model,undefined);assert.equal(modelTask.when.cron,'15 9 */999 1 1,3,5');
      if(modern){assert.equal(modelTask.title,'task-{id}');assert.equal(modelTask.maxActive,1);assert.equal(modelRules.agents[modelTask.to].tier,undefined);assert.equal(modelRules.agents[modelTask.to].maxActive,2);assert.equal(modelRules.agents['codex-sample'].tier,'priority');assert.equal(await browser.evaluate("window.__confirmations.some(x=>x.includes('并发上限会单独计算'))"),true);}
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'second task form did not close');
      if(modern){
        await browser.evaluate("document.querySelector('[data-page=connections]').click();document.querySelector('[data-action=delivery-agent]').click()");
        await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && document.querySelector('#dialog-title').textContent==='交付 Agent 设置'"),'delivery form did not open');
        const parsed=await browser.evaluate("parseDeliveryArgs(['owner/repo','--future','value','--review-policy','owner/policy:ops/review-policy.json'],{'review-policy':true})");assert.deepEqual(parsed.extras,['--future','value']);
        assert.equal(await browser.evaluate("(()=>{try{parseDeliveryArgs(['owner/repo','--','--review-policy','x'],{'review-policy':true});return false}catch{return true}})()"),true);
        await browser.evaluate("document.querySelector('[name=name]').value='测试交付';document.querySelector('[name=repo]').value='owner/repo';document.querySelector('[name=policy]').value='owner/policy:ops/review-policy.json';document.querySelector('[name=review_status]').value='review-check';document.querySelector('[name=toolkit]').value='owner/toolkit';document.querySelector('[name=auto_merge]').checked=true;document.querySelector('#action-form').requestSubmit()");
        const deliveryRules=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return Object.values(r.agents).some(a=>a.name==='测试交付')?r:null;},'delivery settings did not save');
        const delivery=Object.values(deliveryRules.agents).find(a=>a.name==='测试交付');assert.equal(delivery.use,'delivery');assert.ok(delivery.command.includes('--review-policy'));assert.ok(delivery.command.includes('owner/policy:ops/review-policy.json'));assert.ok(delivery.command.includes('--toolkit'));assert.ok(delivery.command.includes('owner/toolkit'));assert.ok(delivery.command.includes('--auto-merge'));
        await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'delivery form did not close');
      }
      await browser.evaluate("document.querySelector('[data-page=connections]').click();document.querySelector('[data-action=rules-section][data-id=agents]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && !!document.querySelector('#tree-editor')"),'agent settings did not open');
      if(modern)assert.equal(await browser.evaluate("[...document.querySelectorAll('#tree-editor datalist option')].some(o=>o.value==='zcode')"),true);
      await browser.evaluate(`(()=>{const g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(['agents','codex-sample']));g.open=true;const c=g.querySelector(':scope > .tree-body > .tree-add [data-tree-choice]');c.value='model';c.dispatchEvent(new Event('change'));g.querySelector(':scope > .tree-body > .tree-add [data-tree-add]').click();})()`);
      await browser.evaluate(`(()=>{const g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(['agents','codex-sample']));const f=[...g.querySelectorAll('.tree-field label')].find(e=>e.querySelector('span').textContent==='模型');const i=f.querySelector('input');i.value='model-b';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#tree-save').click()})()`);
      const agentRules=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return r.agents['codex-sample'].model==='model-b'?r:null;},'agent settings did not save');
      assert.equal(agentRules.agents[modelTask.to].model,'model-a');assert.deepEqual(agentRules.rules.find(x=>x.name==='界面新任务').when,newRule.when);
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'agent settings did not close');
      await browser.evaluate("document.querySelector('[data-page=rules]').click();document.querySelector('[data-action=edit-rules]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && !!document.querySelector('#tree-editor')"),'rule settings did not open');
      const modelIndex=agentRules.rules.findIndex(r=>r.name==='模型选择任务');
      await browser.evaluate(`(()=>{for(const p of [['rules'],['rules',${modelIndex}],['rules',${modelIndex},'when']]){const g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(p));g.open=true;}const g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(['rules',${modelIndex},'when']));g.querySelector('[data-tree-schedule]').click();for(const [k,v] of [['minute','0'],['hour','0'],['day','1'],['month','1']])g.querySelector('[data-schedule="'+k+'"][value="'+v+'"]').checked=true;g.querySelector('[data-tree-schedule-apply]').click();document.querySelector('#tree-save').click()})()`);
      const scheduleRules=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return r.rules.find(x=>x.name==='模型选择任务')?.when.cron==='0 0 1 1 *'?r:null;},'schedule picker did not save');
      assert.equal(scheduleRules.agents[modelTask.to].model,'model-a');
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'rule settings did not close');
      if(modern){
        await browser.evaluate("document.querySelector('[data-action=edit-rules]').click()");
        await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && !!document.querySelector('#tree-editor')"),'default channel settings did not open');
        await browser.evaluate(`(()=>{let root=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath==='[]');let c=root.querySelector(':scope > .tree-body > .tree-add [data-tree-choice]');c.value='defaultChannels';c.dispatchEvent(new Event('change'));root.querySelector(':scope > .tree-body > .tree-add [data-tree-add]').click();let g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(['defaultChannels']));g.open=true;g.querySelector(':scope > .tree-body > .tree-add [data-tree-add]').click();g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(['defaultChannels']));let s=g.querySelector('[data-tree-value]');s.value='desktop';s.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#tree-save').click()})()`);
        const defaults=await waitFor(async()=>{const r=JSON.parse(await readFile(rulesPath,'utf8'));return r.defaultChannels?.[0]==='desktop'?r:null;},'default channel was not saved');assert.deepEqual(defaults.defaultChannels,['desktop']);
        await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'default channel settings did not close');
      }
      await browser.evaluate("document.querySelector('[data-page=cards]').click()");
    }
    const streamAbort = new AbortController();
    const stream = fetch(`${base}/api/stream?after=${before.seq}`, { headers, signal:streamAbort.signal });
    const emitted = await post({ kind: 'event', data: { id: 'real-loop-1', type: 'try.start', subject: '#1' } });
    assert.deepEqual(emitted.routed, ['试一下']);
    const response = await stream; assert.equal(response.status,200);
    const firstFact = new TextDecoder().decode((await response.body.getReader().read()).value);
    assert.match(firstFact,/event: fact/); assert.ok(Number(firstFact.match(/id: (\d+)/)[1]) > before.seq); streamAbort.abort();
    const card = await waitFor(async () => (await state()).cards.find(c => c.title === '选择颜色'), 'agent did not produce a card');
    assert.deepEqual(card.options, ['蓝色', '绿色']);
    if(browser) {
      await waitFor(()=>browser.evaluate(`!!document.querySelector('[data-action=card][data-id="${card.id}"]')`),'event stream did not refresh the card in the browser',10000);
      await browser.evaluate(`document.querySelector('[data-action=card][data-id="${card.id}"]').click()`);
      await browser.evaluate("document.querySelector('[name=choice]').value='1'; document.querySelector('#action-form').requestSubmit()");
    } else await post({ kind: 'answer', id: card.id, data: { choice: 1 } });
    const done = await waitFor(async () => (await state()).recentCards.find(c => c.id === card.id && c.state === 'done'), 'answer did not complete the follow-up');
    assert.match(done.result, /已根据回答完成/);
    const snapshot = await state(); assert.ok(snapshot.runs.length >= 2);
    const why = await fetch(`${base}/api/why/${snapshot.runs[0].id}`, { headers }); assert.equal(why.status, 200);
    const pause=await post({kind:'pause',id:'试一下',data:{reason:'隔离测试'}});
    const skipped=await post({kind:'event',data:{id:'real-loop-paused',type:'try.start',subject:'#2'}});
    assert.deepEqual(skipped.routed,[]); assert.deepEqual(skipped.paused,['试一下']);
    if(modern){const outcome=await (await fetch(`${base}/api/event-outcome`,{method:'POST',headers,body:JSON.stringify({id:skipped.event})})).json();assert.equal(outcome.event,skipped.event);assert.deepEqual(outcome.runs,[]);if(browser){await browser.evaluate("document.querySelector('[data-page=tools]').click();document.querySelector('[data-action=event-lookup]').click()");await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && document.querySelector('#dialog-title').textContent==='查询事件进展'"),'event lookup form did not open');await browser.evaluate(`document.querySelector('[name=event_id]').value='${skipped.event}';document.querySelector('#action-form').requestSubmit()`);await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='事件进展'"),'event outcome did not display');assert.equal(await browser.evaluate("document.querySelector('#dialog-body').textContent.includes('试一下')"),true);await browser.evaluate("document.querySelector('#dialog-close').click()");}}
    if(modern&&browser){
      await browser.evaluate("document.querySelector('[data-page=rules]').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('[data-action=pause-details][data-id=\"试一下\"]')"),'skipped-event count did not appear');
      await browser.evaluate("document.querySelector('[data-action=resume][data-id=\"试一下\"]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && document.querySelector('#dialog-title').textContent==='规则已恢复'"),'resume did not show skipped events');
      if(process.env.WORKBENCH_SKIPPED_SCREENSHOT)await browser.screenshot(process.env.WORKBENCH_SKIPPED_SCREENSHOT);
      const beforeReplay=await (await fetch(`${base}/api/event-outcome`,{method:'POST',headers,body:JSON.stringify({id:skipped.event})})).json();assert.deepEqual(beforeReplay.runs,[]);
      await browser.evaluate("document.querySelector('[data-action=replay-resumed]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='补跑暂停事件'"),'replay form did not open');
      await browser.evaluate("document.querySelector('#action-form').requestSubmit()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='补跑结果'"),'replay did not finish');
      await browser.evaluate("document.querySelector('#dialog-close').click()");
    } else {const resumed=await post({kind:'resume',id:'试一下',data:{}});if(modern){assert.equal(resumed.paused.skipped.count,1);await post({kind:'replay',id:'试一下',data:{since:resumed.paused.since}});}}
    if(modern){
      const afterReplay=await (await fetch(`${base}/api/event-outcome`,{method:'POST',headers,body:JSON.stringify({id:skipped.event})})).json();assert.equal(afterReplay.runs.length,1);
      const again=await post({kind:'replay',id:'试一下',data:{since:pause.paused.since}});assert.deepEqual(again.events,[]);
      const replayCard=await waitFor(async()=> (await state()).cards.find(c=>c.title==='选择颜色' && c.id!==card.id),'replay did not create a card');
      await post({kind:'resolve',id:replayCard.id,data:{reason:'无需决定'}});await waitFor(async()=> (await state()).recentCards.find(c=>c.id===replayCard.id&&c.state==='closed'),'replay card did not close');
    }
    await post({kind:'run',id:'试一下',data:{reason:'隔离测试'}});
    const another=await waitFor(async()=> (await state()).cards.find(c=>c.title==='选择颜色' && c.id!==card.id),'manual run did not create a second card');
    await post({kind:'resolve',id:another.id,data:{reason:'无需决定'}});
    const closed=await waitFor(async()=> (await state()).recentCards.find(c=>c.id===another.id && c.state==='closed'),'card did not close');
    assert.equal(closed.result,'无需决定');
    if(modern){const history=await (await fetch(`${base}/api/history?rule=${encodeURIComponent('试一下')}`,{headers})).json();assert.ok(history.runs.length>=2);assert.ok(history.runs.every(run=>run.rule==='试一下'));if(browser){await browser.evaluate("document.querySelector('[data-page=runs]').click();document.querySelector('[data-action=history]').click()");await waitFor(()=>browser.evaluate("!!document.querySelector('#history-rule') && !document.querySelector('#history-search').disabled"),'history form did not load');await browser.evaluate("document.querySelector('#history-rule').value='试一下';document.querySelector('#history-search').click()");await waitFor(()=>browser.evaluate("!document.querySelector('#history-search').disabled && document.querySelector('#history-results')?.textContent.includes('试一下')"),'history did not filter by rule');await browser.evaluate("document.querySelector('#dialog-close').click()");}}
    if(codexThread&&browser){
      await browser.evaluate("document.querySelector('[data-page=rules]').click();document.querySelector('[data-action=new-thread-task]').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('[name=thread_id]')"),'thread task form did not open');
      await browser.evaluate(`for (const [key,value] of Object.entries({name:'会话续跑测试',thread_id:'codex://threads/${thread}',prompt:'测试额度',cwd:${JSON.stringify(home)}}))document.querySelector('[name='+key+']').value=value;document.querySelector('#action-form').requestSubmit()`);
      const pinned=await waitFor(async()=>{const data=JSON.parse(await readFile(rulesPath,'utf8'));const rule=data.rules.find(rule=>rule.name==='会话续跑测试');return rule&&{rule,agent:data.agents[rule.to]};},'thread task was not saved');
      assert.deepEqual(pinned.rule.when,{cron:'0 9 * * *'});
      assert.deepEqual(pinned.agent.command,[thread]);
      assert.equal(pinned.agent.access,'read');
      // The stub does not read context.json. Keep the real command and parser independent of runner ACLs.
      if (process.platform === 'win32') {
        const pluginFile=path.join(home,'plugins','codex-thread','agent.ts');
        const installed=await readFile(pluginFile,'utf8');
        const adjusted=installed.replace('...turn, resume: thread','...turn, contextFile: "", resume: thread');
        assert.notEqual(adjusted,installed);
        await writeFile(pluginFile,adjusted);
      }
      await waitFor(async()=>(await state()).lines.some(line=>line.id===pinned.rule.name),'thread rule was not loaded');
      await post({kind:'run',id:pinned.rule.name,data:{}});
      await waitFor(async()=>(await state()).agents.some(agent=>agent.id===pinned.rule.to&&agent.limited?.until),'Codex limit was not reported to the hub').catch(async error=>{
        throw new Error(`${error.message}: ${JSON.stringify((await state()).runs.filter(run=>run.rule===pinned.rule.name))}`);
      });
      const limited=(await state()).runs.find(run=>run.rule===pinned.rule.name);
      assert.equal(limited.state,'queued');
      assert.equal(limited.session,thread);
      if (process.platform === 'win32') {
        const pluginFile=path.join(home,'plugins','codex-thread','agent.ts');
        const installed=await readFile(pluginFile,'utf8');
        await writeFile(pluginFile,installed.replace('...turn, contextFile: "", resume: thread','...turn, resume: thread'));
      }
      await browser.evaluate("document.querySelector('[data-page=connections]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#view').textContent.includes('恢复')"),'limit state was not rendered');
      await browser.evaluate(`document.querySelector('[data-page=rules]').click();document.querySelector('[data-action=edit-task][data-id="会话续跑测试"]').click()`);
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && document.querySelector('#dialog-title').textContent==='编辑会话任务' && document.querySelector('[name=thread_id]')?.value"),'thread task editor did not restore the ID');
      await browser.evaluate("document.querySelector('[name=prompt]').value='额度恢复后接续';const trigger=document.querySelector('[name=trigger]');trigger.value='weekly';trigger.dispatchEvent(new Event('change'));document.querySelector('#action-form').requestSubmit()");
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'thread task edit was not saved');
      const edited=JSON.parse(await readFile(rulesPath,'utf8')).rules.find(rule=>rule.name===pinned.rule.name);
      assert.equal(edited.prompt,'额度恢复后接续');
      assert.equal(edited.when.cron,'0 9 * * 1');
      await waitFor(async()=>(await state()).lines.some(line=>line.id===pinned.rule.name&&line.every!=='每天 09:00'),'thread task edit was not loaded',6000).catch(async error=>{
        throw new Error(`${error.message}: ${JSON.stringify((await state()).lines.find(line=>line.id===pinned.rule.name))}`);
      });
      await post({kind:'run',id:pinned.rule.name,data:{}});
      const completed=await waitFor(async()=>(await state()).runs.find(run=>run.rule===pinned.rule.name&&run.state==='done'),'thread did not resume',12000).catch(async error=>{
        throw new Error(`${error.message}: ${JSON.stringify((await state()).runs.filter(run=>run.rule===pinned.rule.name))}`);
      });
      assert.equal(completed.session,thread);
      assert.equal(completed.usage.input,77);
    }
    if(browser) {
      await browser.evaluate("document.querySelector('[data-page=rules]').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('[data-action=rule-run][data-id=\"界面新任务\"]')"),'created task was not available to run');
      await browser.evaluate("document.querySelector('[data-action=rule-run][data-id=\"界面新任务\"]').click()");
      assert.equal(await browser.evaluate("document.querySelector('[name=rule]').value"),'界面新任务');
      await browser.evaluate("document.querySelector('#action-form').requestSubmit()");
      const taskCard=await waitFor(async()=> (await state()).cards.find(c=>c.rule==='界面新任务'),'created task did not run');
      await post({kind:'answer',id:taskCard.id,data:{choice:1}});
      await waitFor(async()=> (await state()).recentCards.find(c=>c.id===taskCard.id&&c.state==='done'),'created task did not complete after answer');
      await post({kind:'pause',id:'界面新任务',data:{reason:'测试移除'}});
      const rulesSnapshot=await (await fetch(`${base}/api/rules`,{headers})).json();const nextRules=JSON.parse(rulesSnapshot.text);nextRules.rules=nextRules.rules.filter(r=>r.name!=='界面新任务');
      const removed=await fetch(`${base}/api/rules`,{method:'POST',headers,body:JSON.stringify({text:JSON.stringify(nextRules),hash:rulesSnapshot.hash,save:true})});assert.equal(removed.status,200);
      await waitFor(async()=>{const s=await state();return !s.lines.some(r=>r.name==='界面新任务')&&s.pauses.some(p=>p.name==='界面新任务');},'removed pause did not appear in state');
      await waitFor(()=>browser.evaluate("document.querySelector('#view')?.textContent.includes('已移除但仍暂停')"),'removed pause did not appear in the interface');
      await browser.evaluate("document.querySelector('[data-action=resume][data-id=\"界面新任务\"]').click()");
      await waitFor(async()=>!(await state()).pauses.some(p=>p.name==='界面新任务'),'removed rule pause was not resumed');
    }
    const created=await job(['key','new','source','test-source']); assert.equal(created.code,0); assert.match(created.output.trim(),/^[A-Za-z0-9_-]{43}$/);
    const listed=await job(['key','list']); assert.equal(listed.code,0); assert.match(listed.output,/source test-source/);
    const removed=await job(['key','remove','source','test-source']); assert.equal(removed.code,0);
    const repository=path.join(home,'my-plugin'); await mkdir(repository);
    await writeFile(path.join(repository,'agent.ts'),'export default {};\n');
    const git = (...args) => spawnSync('git',args,{cwd:repository,encoding:'utf8'});
    assert.equal(git('init','-q').status,0); assert.equal(git('add','agent.ts').status,0);
    assert.equal(git('-c','user.name=Workbench Test','-c','user.email=test@example.invalid','commit','-qm','fixture').status,0);
    const installed=await job(['add',pathToFileURL(repository).href]); assert.equal(installed.code,0,installed.output);
    assert.equal(existsSync(path.join(home,'plugins','my-plugin','agent.ts')),true);
    const backupPath=path.join(home,'test-backup'); const backup=await job(['backup',backupPath]); assert.equal(backup.code,0,backup.output);
    assert.equal(existsSync(path.join(backupPath,'hub.db')),true);
    if(browser) {
      await browser.evaluate("document.querySelector('[data-page=tools]').click(); document.querySelector('[data-action=settings][data-id=config]').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('#tree-editor')"),'configuration editor did not open');
      assert.equal(await browser.evaluate("[...document.querySelectorAll('.tree-field label')].find(e=>e.querySelector('span').textContent==='本人密钥').querySelector('input').type"),'password');
      await browser.evaluate("[...document.querySelectorAll('.tree-field label')].find(e=>e.querySelector('span').textContent==='本人密钥').querySelector('[data-tree-reveal]').click()");
      assert.equal(await browser.evaluate("[...document.querySelectorAll('.tree-field label')].find(e=>e.querySelector('span').textContent==='本人密钥').querySelector('input').type"),'text');
      await browser.evaluate(`(()=>{const g=[...document.querySelectorAll('details')].find(e=>e.dataset.treePath===JSON.stringify(['worker']));g.open=true;const c=g.querySelector(':scope > .tree-body > .tree-add [data-tree-choice]');c.value='capacity';c.dispatchEvent(new Event('change'));g.querySelector(':scope > .tree-body > .tree-add [data-tree-add]').click();})()`);
      await browser.evaluate(`(()=>{const f=[...document.querySelectorAll('.tree-field label')].find(e=>e.querySelector('span').textContent==='接单容量');const i=f.querySelector('input');i.value='3';i.dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#tree-save').click()})()`);
      const saved=await waitFor(async()=>{const c=JSON.parse(await readFile(configPath,'utf8'));return c.worker.capacity===3?c:null;},'configuration form did not save');
      assert.equal(saved.owner,config.owner);assert.equal(saved.worker.key,config.worker.key);
      await waitFor(()=>browser.evaluate("!document.querySelector('#dialog').open"),'configuration form did not close');
      await browser.evaluate("document.querySelector('[data-action=settings][data-id=secrets]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog').open && !!document.querySelector('[data-action=secret-edit]')"),'secrets form did not open');
      await browser.evaluate("document.querySelector('[data-action=secret-edit]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='添加环境变量'"),'secret add form did not open');
      await browser.evaluate("document.querySelector('[name=name]').value='TEST_SECRET';document.querySelector('[name=value]').value='test-value';document.querySelector('#action-form').requestSubmit()");
      await waitFor(async()=> (await readFile(path.join(home,'secrets.env'),'utf8').catch(()=>'' )).includes('TEST_SECRET='),'secret form did not save');
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='密钥与环境变量'"),'secret list did not reopen');
      await browser.evaluate("document.querySelector('[data-action=secret-view][data-id=TEST_SECRET]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#secret-value')?.value==='test-value'"),'secret value did not open');
      await browser.evaluate("document.querySelector('[data-action=settings][data-id=secrets]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='密钥与环境变量'"),'secret list did not return');
      await browser.evaluate("document.querySelector('[data-action=secret-remove][data-id=TEST_SECRET]').click()");
      await waitFor(async()=> !(await readFile(path.join(home,'secrets.env'),'utf8')).includes('TEST_SECRET='),'secret form did not delete');
      await waitFor(()=>browser.evaluate("document.querySelector('#dialog-title').textContent==='密钥与环境变量' && !document.querySelector('[data-action=secret-remove][data-id=TEST_SECRET]')"),'secret list did not update');
      await browser.evaluate("document.querySelector('#dialog-close').click()");
      await browser.evaluate("document.querySelector('[data-action=manage][data-id=key-list]').click()");
      await waitFor(()=>browser.evaluate("document.querySelector('#job-status')?.textContent.includes('退出码 0')"),'CLI job did not finish in the browser');
      assert.deepEqual(browser.errors,[]);
    }
    if(browser) {
      await browser.evaluate("document.querySelector('#dialog-close').click();document.querySelector('[data-action=runtime]').click()");
      await waitFor(()=>browser.evaluate("!!document.querySelector('[data-action=runtime-stop]')"),'runtime controls did not reopen');
      await browser.evaluate("document.querySelector('[data-action=runtime-stop]').click()");
    } else assert.equal((await runtime('stop')).status,200);
    await waitFor(async()=> (await (await fetch(`${base}/api/runtime`,{headers})).json()).state==='stopped','managed hub did not stop');
    const restored=await job(['restore',backupPath,'--yes']); assert.equal(restored.code,0,restored.output);
  } finally {
    if(browser)await browser.close(); await stop(workbench); await rm(home, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  }
});
