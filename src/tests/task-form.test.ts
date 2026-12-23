import { describe, expect, it } from 'vitest';
import { applyDraftToRules, cronFromDraft, describeCron, draftFromRule } from '../features/tasks/task-form';
import { emptyTaskDraft } from '../schemas/task';
import type { RuleConfig, RuleDocument } from '../types/models';

const base: RuleDocument = {
  timezone: 'Asia/Shanghai',
  sources: { local: { name: '本机' } },
  agents: { codex: { name: 'Codex', worker: 'worker-1', use: 'codex', access: 'edit' } },
  channels: { desktop: { name: '桌面' } },
  rules: [],
};

describe('task form model', () => {
  it('builds preset cron expressions without changing timezone semantics', () => {
    expect(cronFromDraft({ ...emptyTaskDraft, trigger: 'minutes', interval: '15' })).toBe('*/15 * * * *');
    expect(cronFromDraft({ ...emptyTaskDraft, trigger: 'hourly', hourMinute: '30' })).toBe('30 * * * *');
    expect(cronFromDraft({ ...emptyTaskDraft, trigger: 'weekdays', time: '09:30' })).toBe('30 9 * * 1-5');
    expect(describeCron('30 9 * * 1-5')).toBe('工作日 09:30');
  });

  it('recognizes legacy manual rules and preserves their trigger on edit', () => {
    const rule: RuleConfig = { name: '手动任务', when: { source: 'local', types: ['workbench.abcdef12'] }, to: 'codex', cwd: 'C:\\work', prompt: '执行' };
    const draft = draftFromRule(rule);
    expect(draft.trigger).toBe('keep');
    const next = applyDraftToRules({ ...base, rules: [rule] }, rule, draft, 'codex');
    expect(next.rules[0].when).toEqual(rule.when);
  });

  it('creates a fresh manual trigger for a duplicated task', () => {
    const rule: RuleConfig = { name: '手动任务', when: { source: 'local', types: ['workbench.abcdef12'] }, to: 'codex', cwd: 'C:\\work', prompt: '执行' };
    const draft = { ...draftFromRule(rule, true), name: '手动任务 副本' };
    const next = applyDraftToRules(base, undefined, draft, 'codex');
    expect(next.rules[0].when).not.toEqual(rule.when);
    expect(next.rules[0].name).toBe('手动任务 副本');
  });

  it.each(['*/15 * * * *', '15 9 */999 1 1,3,5', '0 9 * 7 1'])('preserves %s when changing only the instructions', (cron) => {
    const rule: RuleConfig = { name: '定时任务', when: { cron }, to: 'codex', cwd: 'C:\\work', prompt: '旧指令' };
    const next = applyDraftToRules({ ...base, rules: [rule] }, rule, { ...draftFromRule(rule), prompt: '新指令' }, 'codex');
    expect(next.rules[0].when).toEqual(rule.when);
    expect(next.rules[0].prompt).toBe('新指令');
  });

  it('keeps task and Agent limits as separate fields', () => {
    const next = applyDraftToRules(base, undefined, { ...emptyTaskDraft, name: '限流', cwd: 'C:\\work', prompt: '执行', agent: 'codex', maxActive: '2', parallel: '3' }, 'codex');
    expect(next.rules[0].maxActive).toBe(2);
    expect(next.rules[0].parallel).toBe(3);
    expect(next.agents.codex.maxActive).toBeUndefined();
  });
});
