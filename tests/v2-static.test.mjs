import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const app = path.resolve(process.env.AGENT_AUTOLOOP_APP || path.join(root, '..', 'app'));

test('V2 static assets are served with token injection and legacy fallback', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'workbench-v2-static-'));
  let child;
  try {
    await writeFile(path.join(home, 'config.json'), JSON.stringify({ url: 'http://127.0.0.1:1', owner: 'owner' }));
    await writeFile(path.join(home, 'rules.json'), await readFile(path.join(app, 'tests', 'rules.fixture.json')));
    child = spawn(process.execPath, [path.join(root, 'server.mjs')], { env: { ...process.env, AGENT_AUTOLOOP_HOME: home, AGENT_AUTOLOOP_APP: app, WORKBENCH_PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe'] });
    const [chunk] = await once(child.stdout, 'data');
    const base = chunk.toString().trim().split(' ').at(-1);
    const html = await (await fetch(base)).text();
    assert.match(html, /\/v2\/assets\/[^\"]+\.js/);
    assert.doesNotMatch(html, /__WORKBENCH_TOKEN__/);
    const token = /name="workbench-token" content="([^"]+)"/.exec(html)[1];
    assert.ok(token.length >= 32);
    const asset = /src="([^"]+\.js)"/.exec(html)[1];
    const response = await fetch(base + asset);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /javascript/);
    assert.equal((await fetch(`${base}/v2/assets/missing.js`)).status, 404);
    const legacy = await (await fetch(`${base}/?legacy=1`)).text();
    assert.match(legacy, /\/app\.js/);
    assert.equal((await fetch(`${base}/v2/../server.mjs`)).status, 403);
  } finally {
    if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    await rm(home, { recursive: true, force: true });
  }
});
