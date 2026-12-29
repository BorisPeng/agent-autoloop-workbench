import type { AgentConfig, RuleConfig, RuleDocument } from '../../types/models';
import type { TaskDraft } from '../../schemas/task';

export function modelSupport(agent?: AgentConfig) {
  if (!agent) return { model: false, effort: false };
  if (['codex', 'codex-thread', 'claude'].includes(agent.use)) return { model: true, effort: true };
  if (agent.use === 'command') return { model: (agent.command ?? []).some((item) => item.includes('{model}')), effort: (agent.command ?? []).some((item) => item.includes('{effort}')) };
  return { model: false, effort: false };
}

export function cronFromDraft(draft: TaskDraft): string {
  if (draft.trigger === 'custom') return draft.cron?.trim() ?? '';
  if (draft.trigger === 'minutes') return `*/${draft.interval || '5'} * * * *`;
  if (draft.trigger === 'hourly') return `${Number(draft.hourMinute ?? 0)} * * * *`;
  const [hour, minute] = (draft.time || '09:00').split(':').map(Number);
  const day = draft.trigger === 'monthly' ? draft.monthday || '1' : '*';
  const week = draft.trigger === 'weekly' ? draft.weekday || '1' : draft.trigger === 'weekdays' ? '1-5' : '*';
  return `${minute} ${hour} ${day} * ${week}`;
}

export function describeCron(cron: string) {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return '需要 5 段 Cron 表达式';
  const [minute, hour, day, month, week] = parts;
  const everyDay = day === '*' && month === '*' && week === '*';
  if (/^\*\/\d+$/.test(minute) && hour === '*' && everyDay) return `每 ${minute.slice(2)} 分钟`;
  if (/^\d+$/.test(minute) && hour === '*' && everyDay) return `每小时第 ${minute} 分钟`;
  if (/^\d+$/.test(minute) && /^\d+$/.test(hour) && day === '*' && month === '*' && week === '*') return `每天 ${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  if (/^\d+$/.test(minute) && /^\d+$/.test(hour) && day === '*' && month === '*' && week === '1-5') return `工作日 ${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  return `Cron：${cron}`;
}

export function draftFromRule(rule: RuleConfig, duplicate = false): TaskDraft {
  const when = rule.when;
  if ('cron' in when) {
    return {
      name: rule.name,
      prompt: rule.prompt ?? '',
      cwd: rule.cwd,
      agent: rule.to,
      trigger: duplicate ? 'custom' : 'keep',
      cron: when.cron,
      model: '',
      effort: '',
      tier: '__inherit__',
      access: '__inherit__',
      maxActive: rule.maxActive?.toString() ?? '',
      sessionTitle: rule.title ?? '',
      parallel: rule.parallel?.toString() ?? '',
      group: rule.group ?? '',
      tell: rule.tell ?? 'needed',
      doneRequiresReceipt: rule.doneRequiresReceipt,
      resume: rule.resume ?? false,
      channels: rule.channels ?? [],
    };
  }
  return {
    name: rule.name,
    prompt: rule.prompt ?? '',
    cwd: rule.cwd,
    agent: rule.to,
    trigger: !duplicate ? 'keep' : when.types.length === 1 && /^workbench\.[a-f0-9]{8}$/.test(when.types[0]) ? 'manual' : 'event',
    source: when.source,
    types: when.types.join(', '),
    hourMinute: '0',
    model: '',
    effort: '',
    tier: '__inherit__',
    access: '__inherit__',
    maxActive: rule.maxActive?.toString() ?? '',
    sessionTitle: rule.title ?? '',
    parallel: rule.parallel?.toString() ?? '',
    group: rule.group ?? '',
    tell: rule.tell ?? 'needed',
    doneRequiresReceipt: rule.doneRequiresReceipt,
    resume: rule.resume ?? false,
    channels: rule.channels ?? [],
  };
}

export function applyDraftToRules(base: RuleDocument, original: RuleConfig | undefined, draft: TaskDraft, agentId: string, nextAgent?: AgentConfig): RuleDocument {
  const data: RuleDocument = structuredClone(base);
  let when: RuleConfig['when'];
  if (draft.trigger === 'keep') {
    if (!original) throw new Error('请选择触发方式');
    when = original.when;
  } else if (draft.trigger === 'manual') {
    const source = data.sources.local ? 'local' : Object.keys(data.sources)[0];
    if (!source) throw new Error('手动任务需要至少一个事件来源');
    when = { source, types: [`workbench.${crypto.randomUUID().slice(0, 8)}`] };
  } else if (draft.trigger === 'event') {
    const types = (draft.types ?? '').split(/[,，\n]/).map((item) => item.trim()).filter(Boolean);
    if (!draft.source || !types.length) throw new Error('请选择事件来源并填写事件类型');
    when = { source: draft.source, types };
  } else {
    when = { cron: cronFromDraft(draft) };
  }
  if (nextAgent) data.agents[agentId] = nextAgent;
  const task: RuleConfig = {
    ...(original ?? {}),
    name: draft.name.trim(),
    when,
    to: agentId,
    cwd: draft.cwd.trim(),
  };
  if (draft.prompt.trim()) task.prompt = draft.prompt.trim(); else delete task.prompt;
  if (draft.maxActive) task.maxActive = Number(draft.maxActive); else delete task.maxActive;
  if ((draft.sessionTitle ?? '').trim()) task.title = draft.sessionTitle!.trim(); else delete task.title;
  if (draft.parallel) task.parallel = Number(draft.parallel); else delete task.parallel;
  if ((draft.group ?? '').trim()) task.group = draft.group!.trim(); else delete task.group;
  if (draft.tell) task.tell = draft.tell as RuleConfig['tell'];
  if (draft.doneRequiresReceipt) task.doneRequiresReceipt = true;
  else delete task.doneRequiresReceipt;
  if (draft.resume) task.resume = true; else delete task.resume;
  if (draft.channels?.length) task.channels = draft.channels; else delete task.channels;
  const configuredAgent = data.agents[agentId];
  if (configuredAgent?.use === 'codex-thread') {
    task.group = `codex-thread-${configuredAgent.command?.[0]?.toLowerCase()}`;
    delete task.parallel;
    delete task.resume;
  }
  if (original) {
    const index = data.rules.findIndex((rule) => rule.name === original.name);
    if (index === -1) throw new Error('此任务已被删除或重命名，请返回任务列表。');
    data.rules[index] = task;
  }
  else data.rules.push(task);
  return data;
}
