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
  if (minute.startsWith('*/') && hour === '*') return `每 ${minute.slice(2)} 分钟`;
  if (/^\d+$/.test(minute) && hour === '*') return `每小时第 ${minute} 分钟`;
  if (/^\d+$/.test(minute) && /^\d+$/.test(hour) && day === '*' && month === '*' && week === '*') return `每天 ${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  if (week === '1-5') return `工作日 ${hour.padStart(2, '0')}:${minute.padStart(2, '0')}`;
  return `Cron：${cron}`;
}

export function draftFromRule(rule: RuleConfig): TaskDraft {
  const when = rule.when;
  if ('cron' in when) {
    const parts = when.cron.split(/\s+/);
    const trigger = when.cron === '*/5 * * * *' ? 'minutes' : parts[1] === '*' ? 'hourly' : parts[4] === '1-5' ? 'weekdays' : parts[2] !== '*' ? 'monthly' : parts[4] !== '*' ? 'weekly' : 'daily';
    return {
      name: rule.name,
      prompt: rule.prompt ?? '',
      cwd: rule.cwd,
      agent: rule.to,
      trigger,
      cron: when.cron,
      time: /^\d+$/.test(parts[0]) && /^\d+$/.test(parts[1]) ? `${parts[1].padStart(2, '0')}:${parts[0].padStart(2, '0')}` : '09:00',
      weekday: /^\d+$/.test(parts[4]) ? parts[4] : '1',
      monthday: /^\d+$/.test(parts[2]) ? parts[2] : '1',
      interval: when.cron.startsWith('*/') ? when.cron.split(' ')[0].slice(2) : '5',
      hourMinute: parts[1] === '*' && /^\d+$/.test(parts[0]) ? parts[0] : '0',
      model: '',
      effort: '',
      tier: '__inherit__',
      access: '__inherit__',
      maxActive: rule.maxActive?.toString() ?? '',
      sessionTitle: rule.title ?? '',
      parallel: rule.parallel?.toString() ?? '',
      group: rule.group ?? '',
      tell: rule.tell ?? 'needed',
      resume: rule.resume ?? false,
      channels: rule.channels ?? [],
    };
  }
  return {
    name: rule.name,
    prompt: rule.prompt ?? '',
    cwd: rule.cwd,
    agent: rule.to,
    trigger: when.types.some((type) => type.startsWith('workbench.')) ? 'manual' : 'event',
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
    resume: rule.resume ?? false,
    channels: rule.channels ?? [],
  };
}

export function applyDraftToRules(base: RuleDocument, original: RuleConfig | undefined, draft: TaskDraft, agentId: string, nextAgent?: AgentConfig): RuleDocument {
  const data: RuleDocument = structuredClone(base);
  let when: RuleConfig['when'];
  if (draft.trigger === 'manual') {
    if (original && 'source' in original.when && original.when.types.some((type) => type.startsWith('workbench.'))) {
      when = original.when;
    } else {
      const source = data.sources.local ? 'local' : Object.keys(data.sources)[0];
      if (!source) throw new Error('手动任务需要至少一个事件来源');
      when = { source, types: [`workbench.${crypto.randomUUID().slice(0, 8)}`] };
    }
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
  if (draft.resume) task.resume = true; else delete task.resume;
  if (draft.channels?.length) task.channels = draft.channels; else delete task.channels;
  if (original) data.rules[data.rules.findIndex((rule) => rule.name === original.name)] = task;
  else data.rules.push(task);
  return data;
}
