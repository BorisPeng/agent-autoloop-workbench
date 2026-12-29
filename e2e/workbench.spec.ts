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
  await expect(page.locator('.detail-panel').getByRole('button', { name: '提交回答' })).toHaveCount(0);
});

test('old snapshots without tags still render tasks, inbox and schedules', async ({ page }) => {
  await page.route('**/api/state', async (route) => {
    const response = await route.fetch();
    const snapshot = await response.json();
    for (const item of [...snapshot.cards, ...snapshot.recentCards, ...snapshot.lines]) delete item.tags;
    await route.fulfill({ response, json: snapshot });
  });
  for (const [url, rule] of [['tasks', '每日检查'], ['inbox', '检查完成'], ['schedules', '每日检查']]) {
    await page.goto('/#/' + url);
    if (url === 'inbox') await page.getByRole('tab', { name: '已处理' }).click();
    await expect(page.getByText(rule, { exact: true }).first()).toBeVisible();
  }
});

test('pause updates the open details and resume offers replay from the exact pause time', async ({ page }) => {
  await page.goto('/#/tasks');
  await page.locator('.task-table-row').filter({ hasText: '事件响应' }).click();
  const detail = page.locator('.detail-panel');
  await detail.getByRole('button', { name: '暂停', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '暂停', exact: true }).click();
  await expect(detail.getByText('已暂停', { exact: true })).toBeVisible();
  await expect(detail.getByRole('button', { name: '立即运行' })).toBeDisabled();
  await page.goto('/#/schedules');
  await page.locator('.rule-row').filter({ hasText: '事件响应' }).getByRole('button', { name: '恢复', exact: true }).click();
  await expect(page.getByText('待补跑反馈')).toBeVisible();
  await page.getByRole('button', { name: '从本次暂停开始补跑' }).click();
  await page.getByRole('button', { name: '开始补跑', exact: true }).click();
  await expect(page.getByText('补跑已提交', { exact: true })).toBeVisible();
});

test('editing keeps the original schedule and preloads the bound session ID', async ({ page }) => {
  await page.goto('/#/tasks/' + encodeURIComponent('每日检查') + '/edit');
  await expect(page.getByLabel('触发方式')).toHaveValue('keep');
  await page.getByLabel('任务目标').fill('只修改描述');
  const receipt = page.getByRole('switch', { name: '要求完成回执' });
  await expect(receipt).not.toBeChecked();
  await receipt.click();
  const request = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/rules'));
  await page.getByRole('button', { name: '保存任务', exact: true }).click();
  const body = (await request).postDataJSON();
  expect(JSON.parse(body.text).rules.find((rule) => rule.name === '每日检查').when).toEqual({ cron: '*/15 * * * *' });
  expect(JSON.parse(body.text).rules.find((rule) => rule.name === '每日检查').doneRequiresReceipt).toBe(true);
  await expect(page.getByText('任务已保存', { exact: true })).toBeVisible();

  await page.goto('/#/tasks/' + encodeURIComponent('原会话续跑') + '/edit');
  await expect(page.getByLabel('Codex 会话 ID')).toHaveValue('f0f0f0f0-f0f0-4f0f-8f0f-f0f0f0f0f0f0');
  await page.getByLabel('发给会话的消息').fill('继续编辑会话任务');
  await page.getByRole('button', { name: '保存任务', exact: true }).click();
  await expect(page).toHaveURL(/#\/tasks\?selected=/);
  const saved = JSON.parse(await page.evaluate(async () => {
    const token = document.querySelector<HTMLMetaElement>('meta[name="workbench-token"]')!.content;
    const response = await fetch('/api/rules', { headers: { 'x-workbench-token': token } });
    return (await response.json()).text;
  }));
  expect(saved.rules.find((rule) => rule.name === '原会话续跑').prompt).toBe('继续编辑会话任务');
});

test('delivery review routing requires a policy and disables the local classifier', async ({ page }) => {
  await page.goto('/#/agents');
  await page.getByRole('button', {name:'添加 Agent'}).first().click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Agent 编号').fill('delivery-test');
  await form.getByLabel('显示名称').fill('交付测试');
  await form.getByLabel('接单程序').fill('worker-1');
  await form.getByLabel('接入方式').selectOption('delivery');
  await form.getByLabel('GitHub 仓库').fill('owner/repo');
  await form.getByLabel('本地风险判断程序').fill('C:/tools/risk.exe');
  await form.getByRole('checkbox', {name:'按开发来源审查'}).check();
  await expect(form.getByLabel('本地风险判断程序')).toBeDisabled();
  await form.getByRole('button', {name:'保存 Agent'}).click();
  await expect(form.getByText('按开发来源审查需要共享审查策略')).toBeVisible();
  await form.getByLabel('共享审查策略').fill('owner/policy:ops/review.json');
  const request = page.waitForRequest(req => req.method() === 'POST' && req.url().endsWith('/api/rules'));
  await form.getByRole('button', {name:'保存 Agent'}).click();
  const ruleFile = JSON.parse((await request).postDataJSON().text);
  expect(ruleFile.agents['delivery-test'].command).toEqual(['owner/repo', '--review-by-agent', '--risk-command', 'C:/tools/risk.exe', '--review-policy', 'owner/policy:ops/review.json']);
  await expect(form).not.toBeVisible();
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

test('connection settings open the configuration form with the webhook URL masked', async ({ page }) => {
  await page.goto('/#/settings/connection');
  await page.getByRole('button', { name: '编辑本机连接' }).click();
  await expect(page.getByRole('heading', { name: '本机连接设置' })).toBeVisible();
  await expect(page.locator('#tree-editor input[value="https://example.invalid/test-webhook"]')).toHaveAttribute('type', 'password');
});
