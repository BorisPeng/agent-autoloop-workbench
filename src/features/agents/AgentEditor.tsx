import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { readRulesDocument, writeRulesDocument } from '../../services/api/endpoints';
import { desktop } from '../../services/desktop/bridge';
import type { AgentConfig, Capabilities } from '../../types/models';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../components/ui/Field';
import { useUiStore } from '../../stores/ui.store';

export interface AgentEditorValue {
  id?: string;
  name: string;
  worker: string;
  use: string;
  model: string;
  effort: string;
  tier: string;
  access: AgentConfig['access'];
  maxActive: string;
  fallback: string;
  timeout: string;
  program: string;
  command: string;
  repo: string;
  reviewByAgent: boolean;
  riskCommand: string;
  reviewPolicy: string;
  reviewStatus: string;
  toolkit: string;
  progress: string;
  notify: string;
  autoMerge: boolean;
}

export const emptyAgent: AgentEditorValue = { name: '', worker: '', use: 'codex', model: '', effort: '', tier: '', access: 'edit', maxActive: '', fallback: '', timeout: '', program: '', command: '[]', repo: '', reviewByAgent: false, riskCommand: '', reviewPolicy: '', reviewStatus: '', toolkit: '', progress: '', notify: '', autoMerge: false };

export function parseDeliveryCommand(args: string[]) {
  const values = { repo: args[0] ?? '', reviewByAgent: false, riskCommand: '', reviewPolicy: '', reviewStatus: '', toolkit: '', progress: '', notify: '', autoMerge: false, extras: [] as string[] };
  for (let index = 1; index < args.length; index += 1) {
    const [item, inline] = args[index].split(/=(.*)/s);
    if (item === '--review-by-agent') { values.reviewByAgent = true; continue; }
    if (item === '--auto-merge') { values.autoMerge = true; continue; }
    if (['--risk-command', '--review-policy', '--review-status', '--toolkit', '--progress-command', '--notify-command'].includes(item)) {
      const value = inline ?? args[++index];
      if (value === undefined) continue;
      if (item === '--risk-command') values.riskCommand = value;
      if (item === '--review-policy') values.reviewPolicy = value;
      if (item === '--review-status') values.reviewStatus = value;
      if (item === '--toolkit') values.toolkit = value;
      if (item === '--progress-command') values.progress = value;
      if (item === '--notify-command') values.notify = value;
      continue;
    }
    values.extras.push(args[index]);
  }
  return values;
}

export function AgentEditor({ open, onClose, initial, agents, capabilities }: { open: boolean; onClose: () => void; initial?: AgentEditorValue; agents: Record<string, AgentConfig>; capabilities: Partial<Capabilities> }) {
  const [value, setValue] = useState<AgentEditorValue>(initial ?? emptyAgent);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const client = useQueryClient();
  const toast = useUiStore((store) => store.toast);
  const update = <K extends keyof AgentEditorValue>(key: K, next: AgentEditorValue[K]) => setValue((current) => ({ ...current, [key]: next }));

  const save = async () => {
    setError('');
    if (!value.name.trim() || !value.worker.trim()) { setError('请填写名称和接单程序'); return; }
    if (!initial?.id && !/^[a-z][a-z0-9-]*$/.test(value.id ?? '')) { setError('新 Agent 编号只能使用小写字母、数字和连字符'); return; }
    let command: string[] | undefined;
    if (value.use === 'command' || value.use === 'delivery') {
      try { command = value.use === 'delivery' ? [value.repo, ...(initial ? parseDeliveryCommand(JSON.parse(initial.command)).extras : [])] : JSON.parse(value.command); }
      catch { setError('命令参数需要是 JSON 字符串数组'); return; }
      if (!Array.isArray(command) || !command.every((item) => typeof item === 'string')) { setError('命令参数需要是 JSON 字符串数组'); return; }
      if (value.use === 'delivery') {
        if (!/^[\w.-]+\/[\w.-]+$/.test(value.repo)) { setError('请填写 owner/repository 格式的仓库'); return; }
        if (value.reviewByAgent && !value.reviewPolicy.trim()) { setError('按开发来源审查需要共享审查策略'); return; }
        if (value.riskCommand && !/^(?:[a-z]:[\\/]|\\\\|\/|~\/)/i.test(value.riskCommand)) { setError('风险判断程序请使用绝对路径或 ~/'); return; }
        if (value.reviewByAgent) command.push('--review-by-agent');
        if (value.riskCommand) command.push('--risk-command', value.riskCommand);
        if (value.reviewPolicy) command.push('--review-policy', value.reviewPolicy);
        if (value.reviewStatus) command.push('--review-status', value.reviewStatus);
        if (value.toolkit) command.push('--toolkit', value.toolkit);
        if (value.progress) command.push('--progress-command', value.progress);
        if (value.notify) command.push('--notify-command', value.notify);
        if (value.autoMerge) command.push('--auto-merge');
      }
    }
    setSaving(true);
    try {
      const { data, hash } = await readRulesDocument();
      const id = initial?.id ?? value.id!;
      if (!initial?.id && Object.hasOwn(data.agents, id)) throw new Error('此 Agent 编号已经存在');
      if (initial?.id && !Object.hasOwn(data.agents, id)) throw new Error('此 Agent 已被移除');
      const agent: AgentConfig = { name: value.name.trim(), worker: value.worker.trim(), use: value.use, access: value.access };
      if (value.model) agent.model = value.model;
      if (value.effort) agent.effort = value.effort;
      if (value.tier) agent.tier = value.tier;
      if (value.maxActive) agent.maxActive = Number(value.maxActive);
      if (value.fallback) agent.fallback = value.fallback;
      if (value.timeout) agent.timeout = Number(value.timeout);
      if (value.program) agent.program = value.program;
      if (command) agent.command = command;
      else if (data.agents[id]?.use === value.use && data.agents[id].command) agent.command = data.agents[id].command;
      data.agents[id] = agent;
      await writeRulesDocument(data, hash);
      await client.invalidateQueries({ queryKey: ['hub'] });
      toast({ title: 'Agent 已保存', tone: 'success' });
      onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : '保存失败'); }
    finally { setSaving(false); }
  };

  return <Dialog open={open} onClose={onClose} title={initial?.id ? '编辑 Agent' : '添加 Agent'} description="保存前会使用上游规则校验器检查。" size="lg" footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" loading={saving} onClick={() => void save()}>保存 Agent</Button></>}>
    {error ? <p className="field-error">{error}</p> : null}
    <div className="form-grid">
      {!initial?.id ? <Field label="Agent 编号" required><Input value={value.id ?? ''} onChange={(event) => update('id', event.target.value)} placeholder="codex-main" /></Field> : null}
      <Field label="显示名称" required><Input value={value.name} onChange={(event) => update('name', event.target.value)} /></Field>
      <Field label="接单程序" required><Input value={value.worker} onChange={(event) => update('worker', event.target.value)} list="agent-workers" /></Field>
      <datalist id="agent-workers">{Object.values(agents).map((agent) => <option key={agent.worker} value={agent.worker} />)}</datalist>
      <Field label="接入方式"><Select value={value.use} onChange={(event) => update('use', event.target.value)}><option value="codex">Codex</option><option value="claude">Claude Code</option><option value="dsh">DeepSeek Harness</option>{capabilities.zcode ? <option value="zcode">ZCode</option> : null}<option value="acp">ACP</option><option value="command">自定义命令</option>{capabilities.delivery ? <option value="delivery">交付 Agent</option> : null}</Select></Field>
      <Field label="操作权限"><Select value={value.access} onChange={(event) => update('access', event.target.value as AgentConfig['access'])}><option value="read">只读</option><option value="edit">可编辑工作目录</option><option value="full">完全访问</option></Select></Field>
      <Field label="模型"><Input value={value.model} onChange={(event) => update('model', event.target.value)} placeholder="使用程序默认" /></Field>
      <Field label="思考强度"><Input value={value.effort} onChange={(event) => update('effort', event.target.value)} placeholder="low / medium / high…" /></Field>
      {capabilities.agentTier ? <Field label="服务档位"><Input value={value.tier} onChange={(event) => update('tier', event.target.value)} placeholder="priority" /></Field> : null}
      {capabilities.agentMaxActive ? <Field label="同时执行上限"><Input type="number" min={1} value={value.maxActive} onChange={(event) => update('maxActive', event.target.value)} /></Field> : null}
      {capabilities.agentFallback ? <Field label="额度耗尽时的替补"><Select value={value.fallback} onChange={(event) => update('fallback', event.target.value)}><option value="">不设置</option>{Object.entries(agents).filter(([id]) => id !== initial?.id).map(([id, agent]) => <option key={id} value={id}>{agent.name || id}</option>)}</Select></Field> : null}
      <Field label="超时（分钟）"><Input type="number" min={1} value={value.timeout} onChange={(event) => update('timeout', event.target.value)} /></Field>
      <Field label="程序路径"><div className="copy-row"><Input value={value.program} onChange={(event) => update('program', event.target.value)} /><Button onClick={async () => { const file = await desktop.chooseFile(); if (file) update('program', file); }}>选择</Button></div></Field>
      {value.use === 'command' ? <Field label="命令参数（JSON 数组）" className="span-2"><Textarea className="mono" rows={4} value={value.command} onChange={(event) => update('command', event.target.value)} /></Field> : null}
      {value.use === 'delivery' ? <><Field label="GitHub 仓库" required><Input value={value.repo} onChange={(event) => update('repo', event.target.value)} placeholder="owner/repository" /></Field><Field label="共享审查策略"><Input value={value.reviewPolicy} onChange={(event) => update('reviewPolicy', event.target.value)} placeholder="owner/policy:ops/review-policy.json" /></Field>
        {capabilities.deliveryOptions?.['review-by-agent'] && (
          <Field label="审查分配" hint="需共享策略。可信来源可按策略免审，未知来源走默认审查。">
            <label className="checkbox-line"><input type="checkbox" checked={value.reviewByAgent} onChange={(event) => update('reviewByAgent', event.target.checked)} />按开发来源审查</label>
          </Field>
        )}
        {capabilities.deliveryOptions?.['risk-command'] && (
          <Field className="span-2" label="本地风险判断程序" hint={value.reviewByAgent ? '按开发来源审查时不调用此程序。' : '可选，使用接单电脑上的绝对路径或 ~/。'}>
            <div className="copy-row">
              <Input disabled={value.reviewByAgent} value={value.riskCommand} onChange={(event) => update('riskCommand', event.target.value)} />
              <Button disabled={value.reviewByAgent} onClick={async () => { const file = await desktop.chooseFile(); if (file) update('riskCommand', file); }}>选择</Button>
            </div>
          </Field>
        )}
        <Field label="审查状态"><Input value={value.reviewStatus} onChange={(event) => update('reviewStatus', event.target.value)} /></Field><Field label="工具仓库"><Input value={value.toolkit} onChange={(event) => update('toolkit', event.target.value)} /></Field><Field label="进度程序"><Input value={value.progress} onChange={(event) => update('progress', event.target.value)} /></Field><Field label="通知程序"><Input value={value.notify} onChange={(event) => update('notify', event.target.value)} /></Field><Field label="自动合并"><label className="checkbox-line"><input type="checkbox" checked={value.autoMerge} onChange={(event) => update('autoMerge', event.target.checked)} />检查与审查通过后自动合并</label></Field></> : null}
    </div>
  </Dialog>;
}
