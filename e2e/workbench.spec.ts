import { expect, test } from '@playwright/test';

test('V2 shell, command palette and task details work against the API adapter', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/#/overview');
  await expect(page.getByRole('heading', { name: '工作概览' })).toBeVisible();
  await expect(page.locator('.connection-status')).toContainText('中台已连接');

  await page.keyboard.press('Control+k');
  await page.getByLabel('搜索命令').fill('运行记录');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/runs/);
  await expect(page.getByRole('heading', { name: '运行记录' })).toBeVisible();

  await page.goto('/#/tasks');
  await page.getByRole('button').filter({ hasText: '每日检查' }).first().click();
  await expect(page.locator('.detail-panel')).toContainText('每日检查');
  await expect(page.locator('.detail-panel')).toContainText('立即运行');
  expect(errors).toEqual([]);
});

test('task editor validates and saves through the real rules API', async ({ page }) => {
  await page.goto('/#/tasks/new');
  await page.getByLabel('任务名称').fill('E2E 新建任务');
  await page.getByLabel('任务目标').fill('完成端到端验证');
  await page.getByRole('textbox', { name: /工作目录/ }).fill('C:\\work\\e2e');
  await page.getByRole('button', { name: '保存任务', exact: true }).click();
  await expect(page.getByText('任务已保存', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/selected=E2E/);
});

test('inbox answers preserve ask semantics and refresh the queue', async ({ page }) => {
  await page.goto('/#/inbox');
  await page.getByRole('button').filter({ hasText: '请选择部署环境' }).click();
  await page.getByLabel('选择一个选项').selectOption('1');
  await page.getByRole('button', { name: '提交回答' }).click();
  await expect(page.getByText('回答已提交', { exact: true })).toBeVisible();
  await expect(page.getByRole('button').filter({ hasText: '请选择部署环境' })).toHaveCount(0);
});

test('events and appearance settings are functional', async ({ page }) => {
  await page.goto('/#/events');
  await page.getByLabel('事件类型').fill('feedback.new');
  await page.getByRole('button', { name: '发送事件' }).click();
  await expect(page.getByText('事件已提交', { exact: true })).toBeVisible();
  await expect(page.getByText('事件 #123', { exact: true })).toBeVisible();

  await page.goto('/#/settings/appearance');
  await page.getByRole('button', { name: '浅色', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
