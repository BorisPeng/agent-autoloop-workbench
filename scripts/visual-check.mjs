import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.WORKBENCH_E2E_URL || 'http://127.0.0.1:3390';
const out = path.resolve('docs/frontend-v2/screenshots/round1');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
const errors = [];
let currentRoute = 'startup';
page.on('pageerror', (error) => errors.push(`${currentRoute}: ${error.message}`));
page.on('console', (message) => { if (message.type() === 'error') errors.push(`${currentRoute}: ${message.text()}`); });
await page.goto(base, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#root');
await page.waitForTimeout(1200);
const routes = [
  ['overview', '/overview'],
  ['inbox', '/inbox'],
  ['tasks', '/tasks'],
  ['task-editor', '/tasks/new'],
  ['runs', '/runs'],
  ['schedules', '/schedules'],
  ['codex', '/codex'],
  ['events', '/events'],
  ['agents', '/agents'],
  ['usage', '/usage'],
  ['settings', '/settings/general'],
];
for (const [name, route] of routes) {
  currentRoute = route;
  await page.goto(`${base}/#${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `round1-${name}-dark.png`), fullPage: false });
}
await page.goto(`${base}/#/overview`, { waitUntil: 'domcontentloaded' });
await page.keyboard.press('Control+k');
await page.waitForTimeout(200);
await page.screenshot({ path: path.join(out, 'round1-command-dark.png') });
await page.keyboard.press('Escape');
await page.evaluate(() => localStorage.setItem('workbench.theme', 'light'));
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(out, 'round1-overview-light.png') });
console.log(JSON.stringify({ screenshots: routes.length + 2, errors }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 2;
