import { useState } from 'react';
import { ArrowUpRight, Bell, Play, Radio, Search, Send, WandSparkles } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useHubState, useActionMutation } from '../hooks/queries';
import { endpoints } from '../services/api/endpoints';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Field, Input, Select, Textarea } from '../components/ui/Field';
import { EmptyState, InlineNotice } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { Dialog } from '../components/ui/Dialog';
import { JobDialog } from '../features/tools/JobDialog';
import { useUiStore } from '../stores/ui.store';
import { formatDate } from '../utils/format';
import { readRulesDocument } from '../services/api/endpoints';

export function EventsPage() {
  const state = useHubState();
  const action = useActionMutation<{ event?: number; routed?: string[]; paused?: string[] }>();
  const toast = useUiStore((store) => store.toast);
  const [sourceMode, setSourceMode] = useState('local');
  const [sourceKey, setSourceKey] = useState('');
  const [type, setType] = useState('');
  const [id, setId] = useState('');
  const [subject, setSubject] = useState('');
  const [summary, setSummary] = useState('');
  const [detail, setDetail] = useState('');
  const [link, setLink] = useState('');
  const [preview, setPreview] = useState('');
  const [lookupId, setLookupId] = useState('');
  const [outcome, setOutcome] = useState<Awaited<ReturnType<typeof endpoints.eventOutcome>> | null>(null);
  const [tellOpen, setTellOpen] = useState(false);
  const [tellKey, setTellKey] = useState('');
  const [tellTask, setTellTask] = useState('');
  const [tellText, setTellText] = useState('');
  const [job, setJob] = useState<string | null>(null);
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });

  const payload = () => ({ ...(id ? { id } : { id: crypto.randomUUID() }), type, ...(subject ? { subject } : {}), ...(summary ? { summary } : {}), ...(detail ? { detail } : {}), ...(link ? { link } : {}) });
  const send = async () => {
    if (!type.trim()) { toast({ title: '请填写事件类型', tone: 'warning' }); return; }
    if (sourceMode === 'other' && !sourceKey) { toast({ title: '请填写来源密钥', tone: 'warning' }); return; }
    try {
      const result = await action.mutateAsync({ kind: 'event', data: payload(), sourceKey: sourceMode === 'other' ? sourceKey : undefined });
      toast({ title: '事件已提交', description: `匹配 ${result.routed?.length ?? 0} 条规则`, tone: 'success' });
      if (result.event) { setLookupId(String(result.event)); setOutcome(await endpoints.eventOutcome(result.event, sourceMode === 'other' ? sourceKey : undefined)); }
    } catch (error) { toast({ title: '发送失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const dryRun = async () => {
    if (!type.trim()) { toast({ title: '请填写事件类型', tone: 'warning' }); return; }
    if (sourceMode !== 'local') { toast({ title: '预演只支持本机来源', tone: 'warning' }); return; }
    try {
      const data = payload();
      const args = ['emit', type, '--dry-run'];
      for (const key of ['id', 'subject', 'summary', 'detail', 'link'] as const) if (data[key]) args.push(`--${key}`, data[key]);
      const result = await endpoints.cli(args);
      setPreview(result.output || '无输出');
    } catch (error) { toast({ title: '预演失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const lookup = async () => {
    const event = Number(lookupId);
    if (!Number.isSafeInteger(event) || event <= 0) { toast({ title: '请填写有效的事件编号', tone: 'warning' }); return; }
    try { setOutcome(await endpoints.eventOutcome(event, sourceMode === 'other' ? sourceKey : undefined)); }
    catch (error) { toast({ title: '查询失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const tryFlow = async () => {
    if (!window.confirm('开始试跑会发送 try.start 事件并调用已配置的 Agent。继续？')) return;
    try {
      const stamp = Date.now();
      const result = await action.mutateAsync({ kind: 'event', data: { id: `try-${stamp}`, type: 'try.start', subject: `#${stamp}` } });
      toast({ title: result.routed?.length ? '试跑已启动' : '事件已记录', description: result.routed?.length ? '请在待处理事项查看进展' : '没有规则接收 try.start', tone: result.routed?.length ? 'success' : 'warning' });
    } catch (error) { toast({ title: '试跑失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const tell = async () => {
    if (!tellKey.trim() || !tellText.trim()) { toast({ title: '请填写事项编号和通知内容', tone: 'warning' }); return; }
    try { const started = await endpoints.startJob(['tell', tellKey.trim(), ...(tellTask ? ['--task', tellTask] : [])], tellText); setJob(started.id); setTellOpen(false); setTellKey(''); setTellText(''); }
    catch (error) { toast({ title: '发送失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };

  return (
    <>
      <PageHeader eyebrow="Events" title="事件管理" description="向本机中台发送事件、预演路由并查询真实进展。" actions={<><Button onClick={() => void tryFlow()}><Play size={13} />开始试跑</Button><Button onClick={() => setTellOpen(true)}><Bell size={13} />发送通知</Button></>} />
      <div className="two-column-grid event-layout">
        <Panel title="发送事件" description="事件按现有规则路由，不会绕过中台鉴权。">
          <div className="form-grid">
            <Field label="事件来源"><select name="source_mode" className="input select" value={sourceMode} onChange={(event) => setSourceMode(event.target.value)}><option value="local">本机来源</option><option value="other">其他来源密钥</option></select></Field>
            {sourceMode === 'other' ? <Field label="来源密钥"><Input name="source_key" type="password" value={sourceKey} onChange={(event) => setSourceKey(event.target.value)} autoComplete="off" /></Field> : null}
            <Field label="事件类型" required><Input name="type" value={type} onChange={(event) => setType(event.target.value)} placeholder="feedback.new" /></Field>
            <Field label="事件 ID" hint="留空自动生成"><Input name="id" value={id} onChange={(event) => setId(event.target.value)} /></Field>
            <Field label="对象"><Input name="subject" value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="#12" /></Field>
            <Field label="摘要"><Input name="summary" value={summary} onChange={(event) => setSummary(event.target.value)} /></Field>
            <Field label="详情" className="span-2"><Textarea name="detail" value={detail} onChange={(event) => setDetail(event.target.value)} rows={4} /></Field>
            <Field label="链接" className="span-2"><Input name="link" value={link} onChange={(event) => setLink(event.target.value)} placeholder="https://" /></Field>
          </div>
          <div className="detail-actions"><Button onClick={() => void dryRun()}><WandSparkles size={13} />预演匹配</Button><Button variant="primary" loading={action.isPending} onClick={() => void send()}><Send size={13} />发送事件</Button></div>
          {preview ? <pre className="output-block">{preview}</pre> : null}
        </Panel>
        <div className="stack-lg">
          <Panel title="查询事件进展" description="需要事件所属来源的密钥。"><div className="lookup-row"><Input value={lookupId} onChange={(event) => setLookupId(event.target.value)} placeholder="事件编号" /><Button onClick={() => void lookup()}><Search size={13} />查询</Button></div>{outcome ? <div className="event-outcome"><InlineNotice tone="info" title={`事件 #${outcome.event}`}>已接收：{outcome.routed.join('、') || '无'} · 暂停跳过：{outcome.paused.join('、') || '无'}</InlineNotice>{outcome.runs.length ? outcome.runs.map((run) => <div key={run.run} className="outcome-run"><span className="mono">#{run.run}</span><div><strong>{run.rule}</strong><p>{run.summary || run.error || '尚无摘要'}</p></div><Button variant="ghost" size="sm" onClick={() => { window.location.hash = `#/runs?selected=${run.run}`; }}>查看<ArrowUpRight size={12} /></Button></div>) : <EmptyState title="尚无关联轮次" />}</div> : null}</Panel>
          <QueryState query={state}>{(data) => <Panel title="未匹配与超层事件" description="没有规则接收或达到跳数限制的真实事件" bodyClassName="flush">{data.unrouted.length || data.blocked.length ? <div className="skipped-list">{[...data.blocked.map((event) => ({ ...event, id: event.originRun ?? 0, receivedAt: event.receivedAt, blocked: true as const })), ...data.unrouted.map((event) => ({ ...event, id: event.id ?? 0, receivedAt: data.now, blocked: false as const, blockedLimit: undefined }))].map((event, index) => <div key={`${event.type}-${index}`} className="skipped-row"><span className="mono">{event.id ? `#${event.id}` : <Radio size={13} />}</span><div><strong>{event.type} · {event.subject || '无对象'}</strong><p>{event.summary || '无摘要'}</p><small>{event.blocked ? `超过 ${event.blockedLimit} 层` : '未匹配规则'} · {formatDate(event.receivedAt, true)}</small></div></div>)}</div> : <EmptyState title="没有未匹配或超层事件" />}</Panel>}</QueryState>
        </div>
      </div>
      <Dialog open={tellOpen} onClose={() => setTellOpen(false)} title="发送通知" size="sm" footer={<><Button onClick={() => setTellOpen(false)}>取消</Button><Button variant="primary" onClick={() => void tell()}>发送</Button></>}><Field label="事项编号" required><Input value={tellKey} onChange={(event) => setTellKey(event.target.value)} /></Field><Field label="发送身份"><Select value={tellTask} onChange={(event) => setTellTask(event.target.value)}><option value="">本机来源</option>{(rules.data?.data.elsewhere ?? []).map((task) => <option key={task.name} value={task.name}>外部任务：{task.name}</option>)}</Select></Field><Field label="通知内容" required><Textarea value={tellText} onChange={(event) => setTellText(event.target.value)} rows={4} /></Field></Dialog>
      <JobDialog id={job} onClose={() => setJob(null)} />
    </>
  );
}
