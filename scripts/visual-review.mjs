import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const base = process.env.WORKBENCH_E2E_URL || 'http://127.0.0.1:3390';
const round = process.env.VISUAL_ROUND || 'round2';
const out = path.resolve(`docs/frontend-v2/screenshots/${round}`);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const checks = [];

async function makePage({ width, height, scale = 1, longText = false, offline = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, colorScheme: 'dark' });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (!offline && message.type() === 'error') errors.push(message.text()); });
  if (longText) {
    await page.route('**/api/state*', async (route) => {
      const response = await route.fetch();
      const data = await response.json();
      if (data.lines?.[0]) {
        data.lines[0].name = '这是一个用于验证长中文文本显示的任务名称，包含完整的项目背景、执行目标和协作说明';
        data.lines[0].tags = ['长文本验证', '桌面适配', '高信息密度'];
      }
      if (data.runs?.[0]) data.runs[0].summary = '这是一段很长的运行结果摘要，用于验证在 1280×720、125% 与 150% 显示缩放下不会重叠、不会被截断成不可读内容，并且详情面板中的操作仍然可用。'.repeat(3);
      if (data.cards?.[0]) data.cards[0].text = '请确认是否继续执行。'.repeat(30);
      await route.fulfill({ response, json: data });
    });
  }
  if (offline) {
    await page.route('**/api/state*', (route) => route.abort());
    await page.route('**/api/stream*', (route) => route.abort());
  }
  return page;
}

async function capture(page, name, route) {
  await page.goto(`${base}/#${route}`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(out, `${name}.png`), fullPage: false });
  const metrics = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('.page-actions button, .editor-save-actions button')].map((element) => {
      const rect = element.getBoundingClientRect();
      return { text: element.textContent?.trim(), visible: rect.width > 0 && rect.height > 0, inside: rect.left >= 0 && rect.right <= innerWidth + 1 && rect.top >= 0 && rect.bottom <= innerHeight + 1 };
    });
    return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth, buttons };
  });
  checks.push({ name, ...metrics });
}

if (round === 'round2') {
  const page = await makePage({ width: 1440, height: 900 });
  for (const [name, route] of [['overview', '/overview'], ['tasks', '/tasks'], ['task-editor', '/tasks/new'], ['runs', '/runs'], ['settings', '/settings/general']]) await capture(page, `${name}-dark`, route);
  await page.goto(`${base}/#/overview`, { waitUntil: 'domcontentloaded' });
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(out, 'command-dark.png') });
  await page.keyboard.press('Escape');
  await page.evaluate(() => localStorage.setItem('workbench.theme', 'light'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, 'overview-light.png') });
  await page.close();
} else {
  for (const size of [{ width: 1280, height: 720, scale: 1 }, { width: 1440, height: 900, scale: 1.25 }, { width: 1920, height: 1080, scale: 1 }, { width: 2560, height: 1440, scale: 1.5 }]) {
    const page = await makePage({ ...size, longText: true });
    const suffix = `${size.width}x${size.height}@${size.scale}`;
    for (const [name, route] of [['overview', '/overview'], ['tasks', '/tasks'], ['task-editor', '/tasks/new'], ['inbox', '/inbox'], ['runs', '/runs']]) await capture(page, `${name}-${suffix}`, route);
    await page.close();
  }
  const offline = await makePage({ width: 1280, height: 720, offline: true });
  await capture(offline, 'overview-offline', '/overview');
  await offline.close();
}

console.log(JSON.stringify({ round, screenshots: checks.length, errors, checks }, null, 2));
await browser.close();
if (errors.length) process.exitCode = 2;
