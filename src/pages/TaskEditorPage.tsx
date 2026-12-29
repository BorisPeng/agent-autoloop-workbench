import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Check, ChevronDown, Clock3, FolderOpen, Save, Sparkles } from 'lucide-react';
import { emptyTaskDraft, taskDraftSchema, type TaskDraft } from '../schemas/task';
import { applyDraftToRules, cronFromDraft, describeCron, draftFromRule, modelSupport } from '../features/tasks/task-form';
import { endpoints, readRulesDocument, writeRulesDocument } from '../services/api/endpoints';
import { ApiError } from '../services/api/client';
import { desktop } from '../services/desktop/bridge';
import { useCapabilities, useHubState, useModels } from '../hooks/queries';
import { Button } from '../components/ui/Button';
import { Field, Input, Select, Textarea } from '../components/ui/Field';
import { Badge } from '../components/ui/Badge';
import { InlineNotice, Spinner } from '../components/ui/Feedback';
import { Dialog } from '../components/ui/Dialog';
import { Panel, PageHeader } from '../components/ui/Layout';
import { Switch } from '../components/ui/Switch';
import { useUiStore } from '../stores/ui.store';
import type { AgentConfig, Capabilities, Model, RuleConfig, RuleDocument } from '../types/models';
import { lineDiff } from '../utils/diff';

interface EditorProps {
  data: RuleDocument;
  hash: string;
  original?: RuleConfig;
  duplicate: boolean;
  thread?: string;
  forcePinned?: boolean;
  models: Model[];
  capabilities: Capabilities;
  localWorker: string | null;
}

function TaskEditorForm({ data: initialData, hash: initialHash, original: sourceRule, duplicate, thread, forcePinned = false, models, capabilities, localWorker }: EditorProps) {
  const [{ data, hash }, setBase] = useState({ data: initialData, hash: initialHash });
  const original = sourceRule ? data.rules.find((rule) => rule.name === sourceRule.name) : undefined;
  const originalAgent = original ? data.agents[original.to] : undefined;
  const pinned = forcePinned || Boolean(thread || originalAgent?.use === 'codex-thread');
  const editing = Boolean(sourceRule) && !duplicate;
  const firstAgent = Object.keys(data.agents).find((id) => pinned ? data.agents[id].use === 'codex' && data.agents[id].worker === localWorker : data.agents[id].use !== 'codex-thread') ?? '';
  const initial = useMemo<TaskDraft>(() => {
    if (original) return { ...emptyTaskDraft, ...draftFromRule(original, duplicate), name: duplicate ? `${original.name} 副本` : original.name, agent: original.to, threadId: originalAgent?.use === 'codex-thread' ? originalAgent.command?.[0] : undefined, model: originalAgent?.model ?? '', effort: originalAgent?.effort ?? '', tier: '__inherit__', access: '__inherit__' };
    if (forcePinned || thread) return { ...emptyTaskDraft, agent: firstAgent, trigger: 'daily', access: 'read', threadId: thread?.replace(/^codex:\/\/threads\//i, '') ?? '', model: data.agents[firstAgent]?.model ?? '', effort: data.agents[firstAgent]?.effort ?? '' };
    return { ...emptyTaskDraft, agent: firstAgent, model: data.agents[firstAgent]?.model ?? '', effort: data.agents[firstAgent]?.effort ?? '' };
  }, [original, duplicate, thread, originalAgent, firstAgent, data.agents]);
  const draftKey = `workbench.task-draft:${duplicate ? 'copy:' : ''}${original?.name ?? thread ?? (forcePinned ? 'codex-new' : 'new')}`;
  const [draft, setDraft] = useState<TaskDraft>(initial);
  const [customModel, setCustomModel] = useState('');
  const [customTier, setCustomTier] = useState('');
  const [saving, setSaving] = useState<'save' | 'run' | null>(null);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [latest, setLatest] = useState<{ data: RuleDocument; hash: string } | null>(null);
  const [restored, setRestored] = useState(false);
  const [draftSaved, setDraftSaved] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const client = useQueryClient();
  const toast = useUiStore((store) => store.toast);
  const navigate = useNavigate();
  const state = useHubState();

  useEffect(() => {
    try {
      const stored = localStorage.getItem(draftKey);
      if (stored) {
        const parsed = taskDraftSchema.safeParse(JSON.parse(stored));
        if (parsed.success) {
          const saved = parsed.data;
          setDraft({ ...saved, trigger: editing && !saved.triggerEdited ? 'keep' : saved.trigger, threadId: saved.threadId || initial.threadId });
          setRestored(true);
        }
      }
    } catch { /* Ignore corrupt local drafts. */ }
  }, [draftKey]);

  useEffect(() => {
    setDraftSaved(false);
    const timer = setTimeout(() => {
      localStorage.setItem(draftKey, JSON.stringify(draft));
      setDraftSaved(true);
    }, 350);
    return () => clearTimeout(timer);
  }, [draft, draftKey]);

  const agents = useMemo(() => Object.entries(data.agents).filter(([id, agent]) => pinned ? agent.worker === localWorker && (agent.use === 'codex' || id === original?.to && agent.use === 'codex-thread') : agent.use !== 'codex-thread'), [data.agents, pinned, localWorker, original?.to]);
  const selectedAgent = agents.find(([id]) => id === draft.agent)?.[1];
  const support = modelSupport(selectedAgent);
  const sources = Object.entries(data.sources).filter(([id]) => id !== 'schedule');
  const channels = Object.entries(data.channels ?? {});
  const isCodex = selectedAgent?.use === 'codex' || selectedAgent?.use === 'codex-thread';
  const modelChoices = isCodex ? models : selectedAgent?.use === 'claude' ? [{ id: 'sonnet', name: 'Sonnet' }, { id: 'opus', name: 'Opus' }] : [];
  const modelValue = draft.model ?? '';
  const unknownModel = modelValue && !modelChoices.some((model) => model.id === modelValue) ? modelValue : '';
  const effortNames: Record<string, string> = { low: '低', medium: '中', high: '高', xhigh: '很高', max: '最大', ultra: '极高' };

  const update = <K extends keyof TaskDraft>(key: K, value: TaskDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const chooseAgent = (id: string) => {
    const agent = data.agents[id];
    setDraft((current) => ({ ...current, agent: id, model: agent?.model ?? '', effort: agent?.effort ?? '', tier: '__inherit__', access: '__inherit__' }));
    setCustomModel('');
  };
  const chooseDirectory = async () => {
    const value = await desktop.chooseDirectory();
    if (value) update('cwd', value);
  };
  const validation = taskDraftSchema.safeParse(draft);
  const fieldErrors = validation.success ? {} : Object.fromEntries(Object.entries(validation.error.flatten().fieldErrors).map(([key, value]) => [key, value?.[0]]));
  const cron = draft.trigger === 'keep'
    ? original && 'cron' in original.when ? original.when.cron : ''
    : draft.trigger === 'manual' || draft.trigger === 'event' ? '' : cronFromDraft(draft);
  const diff = latest ? lineDiff(JSON.stringify(data, null, 2), JSON.stringify(latest.data, null, 2)) : [];

  const reloadBase = async () => {
    try {
      const current = await readRulesDocument();
      setBase(current);
      setLatest(null);
      setConflict(false);
      setError('');
      toast({ title: '已加载最新配置', description: '草稿仍在表单中，请核对后再保存。', tone: 'neutral' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '无法加载最新配置');
    }
  };
  const save = async (runAfter: boolean) => {
    setError('');
    setConflict(false);
    const parsed = taskDraftSchema.safeParse(draft);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || '请检查表单'); return; }
    if (editing && !original) { setError('此任务已被删除或重命名，请返回任务列表。'); return; }
    if (!selectedAgent) { setError('请选择执行 Agent'); return; }
    if (draft.trigger === 'custom' && !/^\S+\s+\S+\s+\S+\s+\S+\s+\S+$/.test(draft.cron ?? '')) { setError('自定义 Cron 需要 5 个时间字段'); return; }
    if (draft.trigger === 'minutes' && (!/^\d+$/.test(draft.interval ?? '') || Number(draft.interval) < 1 || Number(draft.interval) > 59)) { setError('运行间隔需要是 1 到 59 分钟的整数'); return; }
    if (draft.trigger === 'hourly' && (!/^\d+$/.test(draft.hourMinute ?? '') || Number(draft.hourMinute) > 59)) { setError('每小时分钟数需要在 0 到 59 之间'); return; }
    if (draft.maxActive && (!/^\d+$/.test(draft.maxActive) || Number(draft.maxActive) < 1)) { setError('同时执行上限需要是正整数'); return; }
    if (draft.parallel && (!/^\d+$/.test(draft.parallel) || Number(draft.parallel) < 1)) { setError('并发数量需要是正整数'); return; }
    if (editing && draft.name.trim() !== original?.name && !window.confirm('更改任务名称后，已有卡片和等待中的事项仍关联原名称。确定更改？')) return;
    if (!draft.prompt.trim() && !original?.skill && selectedAgent.use !== 'command') { setError('请填写任务目标'); return; }
    const target = draft.threadId?.trim().replace(/^codex:\/\/threads\//i, '').toLowerCase();
    if (pinned && !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(target ?? '')) { setError('请填写有效的 Codex 会话 ID'); return; }

    const selectedModel = support.model ? (modelValue === '__custom__' ? customModel.trim() : modelValue) : undefined;
    const selectedEffort = support.effort ? draft.effort || '' : undefined;
    const selectedTier = draft.tier === '__inherit__' ? selectedAgent.tier ?? '' : draft.tier === '__default__' ? '' : draft.tier === '__custom__' ? customTier : draft.tier ?? '';
    if (modelValue === '__custom__' && !selectedModel) { setError('请填写其他模型 ID'); return; }
    if (draft.tier === '__custom__' && !selectedTier.trim()) { setError('请填写其他服务档位'); return; }
    const accessChanged = draft.access !== '__inherit__' && draft.access !== (selectedAgent.access ?? 'edit');
    const modelChanged = support.model && (selectedModel ?? '') !== (selectedAgent.model ?? '');
    const effortChanged = support.effort && (selectedEffort ?? '') !== (selectedAgent.effort ?? '');
    const tierChanged = Boolean(isCodex && capabilities.agentTier && selectedTier !== (selectedAgent.tier ?? ''));
    let agentId = draft.agent;
    let clone: AgentConfig | undefined;
    if (pinned || modelChanged || effortChanged || accessChanged || tierChanged) {
      if (!pinned && selectedAgent.maxActive && !window.confirm('单独设置会创建一个独立 Agent，它的并发上限会单独计算，不再与原 Agent 共用。确定继续？')) return;
      agentId = pinned && editing && original?.to === draft.agent && data.rules.filter((rule) => rule.to === draft.agent).length === 1 ? draft.agent : `wb-${crypto.randomUUID().slice(0, 12)}`;
      clone = { ...selectedAgent, name: pinned ? draft.name.trim() : `${selectedAgent.name || draft.agent} · ${draft.name.trim()}` };
      if (pinned) { clone.use = 'codex-thread'; clone.command = [target!]; clone.maxActive = 1; delete clone.fallback; }
      if (support.model) { if (selectedModel) clone.model = selectedModel; else delete clone.model; }
      if (support.effort) { if (selectedEffort) clone.effort = selectedEffort; else delete clone.effort; }
      if (accessChanged) clone.access = draft.access as AgentConfig['access'];
      if (tierChanged) { if (selectedTier) clone.tier = selectedTier; else delete clone.tier; }
    }

    setSaving(runAfter ? 'run' : 'save');
    try {
      const next = applyDraftToRules(data, editing ? original : undefined, draft, agentId, clone);
      const result = await writeRulesDocument(next, hash, runAfter ? draft.name.trim() : undefined);
      localStorage.removeItem(draftKey);
      await client.invalidateQueries({ queryKey: ['hub'] });
      if (result.runError) toast({ title: '任务已保存，未提交运行', description: result.runError, tone: 'warning' });
      else toast({ title: runAfter ? '任务已保存，运行已提交' : '任务已保存', tone: 'success' });
      navigate(`/tasks?selected=${encodeURIComponent(draft.name.trim())}`);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setConflict(true);
        try { setLatest(await readRulesDocument()); } catch { /* Keep the conflict message. */ }
        setError('配置已被其他程序修改。当前填写内容已保留，请加载最新配置后重试。');
      } else setError(cause instanceof Error ? cause.message : '保存失败');
    } finally {
      setSaving(null);
    }
  };

  if (!agents.length) return <InlineNotice tone="danger" title="没有可用的 Agent">请先在设置中添加 Agent 配置。</InlineNotice>;

  return (
      <>
        <PageHeader eyebrow="Task editor" title={pinned ? (original ? '编辑 Codex 会话任务' : '定时续跑 Codex 会话') : original ? '编辑任务' : '新建任务'} description={pinned ? '使用本机 Codex 登录和原有会话上下文。' : '基础设置与高级参数分开，保存前不会影响正在运行的轮次。'} actions={<Button variant="ghost" onClick={() => navigate('/tasks')}><ArrowLeft size={14} />返回任务</Button>} />
        {restored ? <InlineNotice tone="info" title="已恢复本地草稿" action={<Button size="sm" variant="ghost" onClick={() => { localStorage.removeItem(draftKey); setDraft(initial); setRestored(false); }}>丢弃草稿</Button>}>上次填写的内容已保留，未包含任何密钥。</InlineNotice> : null}
        {conflict ? <InlineNotice tone="warning" title="配置冲突" action={<><Button size="sm" onClick={() => setDiffOpen(true)}>查看差异</Button><Button size="sm" onClick={() => void reloadBase()}>加载最新配置</Button></>}>{error}</InlineNotice> : error ? <InlineNotice tone="danger" title="无法保存">{error}</InlineNotice> : null}
        <div className="editor-layout">
          <div className="editor-main">
            <Panel title="基础设置" description="决定 Agent 要做什么、在哪里执行。">
              <div className="form-grid">
                <Field label="任务名称" required error={fieldErrors.name}><Input name="name" value={draft.name} onChange={(event) => update('name', event.target.value)} placeholder="例如：整理本周资料" /></Field>
                {pinned ? <Field label="Codex 会话 ID" required hint="支持粘贴 codex://threads/ 链接"><Input name="thread_id" className="mono" value={draft.threadId ?? ''} onChange={(event) => update('threadId', event.target.value)} placeholder="019… UUID" /></Field> : null}
                <Field label={pinned ? '发给会话的消息' : '任务目标'} required error={fieldErrors.prompt} className="span-2"><Textarea name="prompt" value={draft.prompt} onChange={(event) => update('prompt', event.target.value)} rows={7} placeholder="描述希望 Agent 完成的事情、完成标准和边界…" /></Field>
                <Field label="工作目录" required error={fieldErrors.cwd} className="span-2"><div className="copy-row"><Input name="cwd" className="mono" value={draft.cwd} onChange={(event) => update('cwd', event.target.value)} placeholder="选择或填写绝对目录" /><Button onClick={() => void chooseDirectory()}><FolderOpen size={13} />选择文件夹</Button></div></Field>
                <Field label="执行 Agent" required error={fieldErrors.agent}><Select name="agent" value={draft.agent} onChange={(event) => chooseAgent(event.target.value)}>{agents.map(([id, agent]) => <option key={id} value={id}>{agent.name || id}（{id}）</option>)}</Select></Field>
                <Field label="触发方式"><Select name="trigger" value={draft.trigger} onChange={(event) => setDraft(current => ({ ...current, trigger: event.target.value as TaskDraft['trigger'], triggerEdited: true }))}>{editing ? <option value="keep">保持当前触发方式</option> : null}<option value="manual">仅手动运行</option><option value="event">收到事件时</option><option value="minutes">每隔几分钟</option><option value="hourly">每小时</option><option value="daily">每天定时</option><option value="weekdays">工作日定时</option><option value="weekly">每周定时</option><option value="monthly">每月定时</option><option value="custom">自定义 Cron</option></Select></Field>
              </div>
            </Panel>

            <Panel title="触发设置" description="定时语义以上游中台为准，不会在浏览器端改写。">
              {draft.trigger === 'event' ? <div className="form-grid"><Field label="事件来源" required><Select name="source" value={draft.source ?? ''} onChange={(event) => update('source', event.target.value)}><option value="">选择来源</option>{sources.map(([id, source]) => <option key={id} value={id}>{source.name || id}</option>)}</Select></Field><Field label="事件类型" required hint="多个类型用逗号分隔"><Input name="types" value={draft.types ?? ''} onChange={(event) => update('types', event.target.value)} placeholder="feedback.new, alert.*" /></Field></div> : null}
              {draft.trigger === 'custom' ? <Field label="Cron 表达式" required hint="分 时 日 月 星期；保存时由上游校验。"><Input name="cron" className="mono" value={draft.cron ?? ''} onChange={(event) => update('cron', event.target.value)} placeholder="*/15 9-18 * * 1-5" /></Field> : null}
              {draft.trigger === 'minutes' || draft.trigger === 'hourly' || ['daily', 'weekdays', 'weekly', 'monthly'].includes(draft.trigger) ? <div className="form-grid">
                {draft.trigger === 'minutes' ? <Field label="间隔（分钟）"><Input name="interval" type="number" min={1} max={59} value={draft.interval} onChange={(event) => update('interval', event.target.value)} /></Field> : null}
                {draft.trigger === 'hourly' ? <Field label="每小时第几分钟"><Input name="hour_minute" type="number" min={0} max={59} value={draft.hourMinute} onChange={(event) => update('hourMinute', event.target.value)} /></Field> : null}
                {['daily', 'weekdays', 'weekly', 'monthly'].includes(draft.trigger) ? <Field label="执行时间"><Input name="time" type="time" value={draft.time} onChange={(event) => update('time', event.target.value)} /></Field> : null}
                {draft.trigger === 'weekly' ? <Field label="星期"><Select name="weekday" value={draft.weekday} onChange={(event) => update('weekday', event.target.value)}>{['日', '一', '二', '三', '四', '五', '六'].map((day, index) => <option key={day} value={index}>星期{day}</option>)}</Select></Field> : null}
                {draft.trigger === 'monthly' ? <Field label="每月日期"><Input name="monthday" type="number" min={1} max={31} value={draft.monthday} onChange={(event) => update('monthday', event.target.value)} /></Field> : null}
              </div> : null}
              {cron ? <div className="cron-preview"><Clock3 size={15} /><div><strong>{describeCron(cron)}</strong><span className="mono">{cron}</span><small>时区：{data.timezone || state.data?.timezone || '中台默认时区'} · 下一次精确时间由中台计算</small></div></div> : <p className="muted">{draft.trigger === 'keep' ? '保留当前事件来源和类型。' : '手动任务不会自动触发；事件任务按来源类型匹配。'}</p>}
            </Panel>

            <Panel title="高级设置" description="根据 Agent 的实际能力显示，不支持的参数不会保存。">
              <details className="advanced-group" open={Boolean(original)}>
                <summary><span><Sparkles size={14} />模型与执行参数</span><ChevronDown size={14} /></summary>
                <div className="form-grid">
                  {support.model ? <><Field label="模型"><Select name="model" value={modelValue} onChange={(event) => { update('model', event.target.value); if (event.target.value !== '__custom__') setCustomModel(''); }}><option value="">使用程序默认模型</option>{modelChoices.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}{unknownModel ? <option value={unknownModel}>{unknownModel}（当前）</option> : null}<option value="__custom__">填写其他模型</option></Select></Field>{modelValue === '__custom__' ? <Field label="其他模型 ID"><Input name="model_custom" value={customModel} onChange={(event) => setCustomModel(event.target.value)} /></Field> : null}</> : <InlineNotice tone="info" title="当前 Agent 不支持单独设置模型">将使用 Agent 自身的配置。</InlineNotice>}
                  {support.effort ? <Field label="思考强度"><Select name="effort" value={draft.effort ?? ''} onChange={(event) => update('effort', event.target.value)}><option value="">使用程序默认强度</option>{Object.entries(effortNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field> : null}
                  {isCodex && capabilities.agentTier ? <Field label="服务档位"><Select name="tier" value={draft.tier} onChange={(event) => update('tier', event.target.value)}><option value="__inherit__">沿用 Agent 设置</option><option value="__default__">Codex 默认</option><option value="priority">优先（Fast）</option><option value="__custom__">其他档位</option></Select></Field> : null}
                  {draft.tier === '__custom__' ? <Field label="其他服务档位"><Input name="tier_custom" value={customTier} onChange={(event) => setCustomTier(event.target.value)} /></Field> : null}
                  <Field label="操作权限"><Select name="task_access" value={draft.access} onChange={(event) => update('access', event.target.value)}><option value="__inherit__">沿用 Agent 设置</option><option value="read">只读</option><option value="edit">可编辑工作目录</option><option value="full">完全访问</option></Select></Field>
                  {capabilities.ruleMaxActive ? <Field label="任务同时执行上限" hint="与 Agent、并发组和 Worker 上限共同生效"><Input name="max_active" type="number" min={1} value={draft.maxActive} onChange={(event) => update('maxActive', event.target.value)} placeholder="不单独限制" /></Field> : null}
                  {capabilities.ruleTitle ? <Field label="会话标题" hint="可使用 {id} 或 {subject}"><Input name="session_title" value={draft.sessionTitle} onChange={(event) => update('sessionTitle', event.target.value)} placeholder="task-{id}" /></Field> : null}
                  {!pinned ? <><Field label="并发组"><Input name="group" value={draft.group} onChange={(event) => update('group', event.target.value)} placeholder="默认使用任务名" /></Field>
                  <Field label="并发数量" hint="不同事项可并行执行的数量"><Input name="parallel" type="number" min={1} value={draft.parallel} onChange={(event) => update('parallel', event.target.value)} placeholder="默认 1" /></Field></> : null}
                  {capabilities.doneRequiresReceipt && (
                    <Field label="完成回执" className="span-2" hint="回执缺失会尝试补写，仍失败时可能重新执行任务。仅为可安全重试的任务开启。">
                      <div className="switch-row">
                        <Switch checked={Boolean(draft.doneRequiresReceipt)} onChange={(checked) => update('doneRequiresReceipt', checked)} label="要求完成回执" />
                        <span>要求 Agent 提交有效回执</span>
                      </div>
                    </Field>
                  )}
                  <Field label="普通通知"><Select name="tell" value={draft.tell} onChange={(event) => update('tell', event.target.value)}><option value="needed">仅需要时</option><option value="always">每轮通知</option><option value="never">不发送普通通知</option></Select></Field>
                  {!pinned ? <Field label="接续上一轮会话"><div className="switch-row"><Switch checked={Boolean(draft.resume)} onChange={(value) => update('resume', value)} label="接续上一轮会话" /><span>适用于同一事项的后续轮次</span></div></Field> : null}
                {channels.length ? <Field label="通知通道" hint="不选择时使用默认通道" className="span-2"><div className="checkbox-grid">{channels.map(([id, channel]) => <label key={id}><input name="channels" type="checkbox" value={id} checked={draft.channels?.includes(id) ?? false} onChange={(event) => update('channels', event.target.checked ? [...(draft.channels ?? []), id] : (draft.channels ?? []).filter((item) => item !== id))} />{channel.name || id}</label>)}</div></Field> : null}
                </div>
              </details>
            </Panel>
          </div>
          <aside className="editor-aside">
            <Panel title="保存前检查">
              <div className="check-list">
                <div className={draft.name ? 'valid' : ''}>{draft.name ? <Check size={13} /> : <span />}任务名称</div>
                <div className={draft.cwd ? 'valid' : ''}>{draft.cwd ? <Check size={13} /> : <span />}工作目录</div>
                <div className={draft.agent ? 'valid' : ''}>{draft.agent ? <Check size={13} /> : <span />}执行 Agent</div>
                <div className={draft.prompt || original?.skill || selectedAgent?.use === 'command' ? 'valid' : ''}>{draft.prompt || original?.skill || selectedAgent?.use === 'command' ? <Check size={13} /> : <span />}任务目标</div>
                {pinned ? <div className={/^[a-f0-9-]{36}$/i.test(draft.threadId ?? '') ? 'valid' : ''}>{/^[a-f0-9-]{36}$/i.test(draft.threadId ?? '') ? <Check size={13} /> : <span />}Codex 会话</div> : null}
              </div>
              <div className="save-status">{draftSaved ? <><Check size={12} />草稿已自动保存</> : <Spinner label="保存草稿…" />}</div>
              <div className="editor-save-actions"><Button variant="primary" disabled={Boolean(saving)} loading={saving === 'save'} onClick={() => void save(false)}><Save size={14} />保存任务</Button><Button disabled={Boolean(saving)} loading={saving === 'run'} onClick={() => void save(true)}>保存并运行</Button></div>
              <p className="field-hint">保存失败会保留当前内容。已有运行中的轮次继续使用原配置。</p>
            </Panel>
            <Panel title="当前 Agent"><div className="agent-summary"><Badge tone={selectedAgent?.use === 'codex-thread' ? 'purple' : 'neutral'}>{selectedAgent?.use || '未选择'}</Badge><dl className="detail-facts"><div><dt>Worker</dt><dd>{selectedAgent?.worker || '—'}</dd></div><div><dt>权限</dt><dd>{selectedAgent?.access ?? 'edit'}</dd></div><div><dt>并发上限</dt><dd>{selectedAgent?.maxActive ?? '未单独限制'}</dd></div>{selectedAgent?.fallback ? <div><dt>替补</dt><dd>{selectedAgent.fallback}</dd></div> : null}</dl></div></Panel>
            {pinned ? <InlineNotice tone="warning" title="避免会话冲突">定时运行期间不要同时手动向同一个 Codex 会话发送消息。</InlineNotice> : null}
          </aside>
        </div>
        <Dialog open={diffOpen} onClose={() => setDiffOpen(false)} title="配置差异" description="左侧为打开编辑器时的配置，右侧为当前磁盘配置。" size="xl"><pre className="diff-block">{diff.map((line, index) => <span key={index} className={`diff-${line.type}`}>{line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '} {line.text}</span>)}</pre></Dialog>
      </>
    );
}

export function TaskEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const from = params.get('from');
  const duplicate = Boolean(from && (!id || from === id));
  const sourceName = id ?? from ?? undefined;
  const threadParam = params.get('thread');
  const forcePinned = threadParam !== null;
  const thread = threadParam || undefined;
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  const models = useModels();
  const capabilities = useCapabilities();
  const original = sourceName ? rules.data?.data.rules.find((rule) => rule.name === sourceName) : undefined;
  const pinned = forcePinned || Boolean(original && rules.data?.data.agents[original.to]?.use === 'codex-thread');
  const worker = useQuery({ queryKey: ['hub', 'local-worker'], queryFn: endpoints.localWorker, enabled: pinned });

  if (rules.isPending || models.isPending || capabilities.isPending || (pinned && worker.isPending)) return <Spinner label="正在读取任务配置…" />;
  if (rules.isError) return <InlineNotice tone="danger" title="无法读取规则配置">{rules.error instanceof Error ? rules.error.message : '请检查规则文件后重试。'}</InlineNotice>;
  if (!capabilities.data) return <InlineNotice tone="danger" title="无法读取中台能力">请检查中台程序目录。</InlineNotice>;
  if (pinned && (!capabilities.data.codexThread || !worker.data?.name)) return <InlineNotice tone="warning" title="当前连接不支持会话续跑">请连接支持此功能的本机中台和接单程序。</InlineNotice>;
  if (sourceName && !original) return <InlineNotice tone="danger" title="没有找到这个任务">它可能已被重命名或删除，请返回任务列表刷新。</InlineNotice>;
  return <TaskEditorForm key={`${id ?? ''}:${from ?? ''}:${threadParam ?? 'regular'}`} data={rules.data.data} hash={rules.data.hash} original={original} duplicate={duplicate} thread={thread} forcePinned={forcePinned} models={models.data?.models ?? []} capabilities={capabilities.data} localWorker={worker.data?.name ?? null} />;
}
