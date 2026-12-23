import { useState } from 'react';
import { CalendarClock, Clock3, ExternalLink, Pause, Play, RefreshCw, TimerReset } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCapabilities, useHubState } from '../hooks/queries';
import { useActionMutation } from '../hooks/queries';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Dialog } from '../components/ui/Dialog';
import { Field, Input, Select } from '../components/ui/Field';
import { EmptyState } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { useUiStore } from '../stores/ui.store';
import { endpoints } from '../services/api/endpoints';
import { JobDialog } from '../features/tools/JobDialog';
import { formatDate, formatRelative } from '../utils/format';
import type { Pause as RulePause, RuleLine } from '../types/models';

function localDateTime(value: string) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 23);
}

export function SchedulesPage({ mode = 'rules' }: { mode?: 'rules' | 'rechecks' }) {
  const state = useHubState();
  const capabilities = useCapabilities();
  const action = useActionMutation<{ paused?: RulePause; events?: unknown[]; runs?: unknown[] }>();
  const toast = useUiStore((store) => store.toast);
  const navigate = useNavigate();
  const [replay, setReplay] = useState<RuleLine | null>(null);
  const [since, setSince] = useState('');
  const [skipped, setSkipped] = useState<RuleLine | null>(null);
  const [wakeRule, setWakeRule] = useState('');
  const [wakeLimit, setWakeLimit] = useState('30');
  const [job, setJob] = useState<string | null>(null);

  const resume = async (line: RuleLine) => {
    try {
      const result = await action.mutateAsync({ kind: 'resume', id: line.id, data: {} });
      if (result.paused?.skipped?.count) { setSkipped({ ...line, paused: result.paused }); }
      else toast({ title: '规则已恢复', tone: 'success' });
    } catch (error) { toast({ title: '恢复失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const run = async (line: RuleLine) => {
    try { await action.mutateAsync({ kind: 'run', id: line.id, data: {} }); toast({ title: '已请求立即运行', tone: 'success' }); }
    catch (error) { toast({ title: '运行失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const doReplay = async () => {
    if (!replay || !since) return;
    try {
      const result = await action.mutateAsync({ kind: 'replay', id: replay.id, data: { since: new Date(since).toISOString() } });
      toast({ title: '补跑已提交', description: `${result.events?.length ?? 0} 条事件 · ${result.runs?.length ?? 0} 轮`, tone: 'success' });
      setReplay(null);
    } catch (error) { toast({ title: '补跑失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const wakeups = async () => {
    if (!/^[1-9]\d*$/.test(wakeLimit) || Number(wakeLimit) > 100) { toast({ title: '轮次数需要在 1 到 100 之间', tone: 'warning' }); return; }
    try { const started = await endpoints.startJob(['wakeups', ...(wakeRule ? [wakeRule] : []), '--limit', wakeLimit]); setJob(started.id); }
    catch (error) { toast({ title: '查询失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const openReplay = (line: RuleLine, start = '') => {
    setSkipped(null);
    setReplay(line);
    setSince(start ? localDateTime(start) : '');
  };

  return (
    <>
      <PageHeader eyebrow={mode === 'rechecks' ? 'Rechecks' : 'Schedules'} title={mode === 'rechecks' ? '复查与补跑' : '规则与调度'} description={mode === 'rechecks' ? '管理 Agent 预约复查、暂停事件与补跑。' : '查看定时规则、事件规则、外部任务和下一次执行时间。'} actions={<Button variant="primary" onClick={() => navigate('/tasks/new')}><CalendarClock size={14} />新建任务</Button>} />
      <QueryState query={state}>
        {(data) => mode === 'rechecks' ? (
          <>
            <Panel title="唤醒统计" description="按规则和叫醒原因汇总最近轮次" action={<Button size="sm" variant="primary" onClick={() => void wakeups()}>查看统计</Button>}>
              <div className="form-grid"><Field label="规则"><Select value={wakeRule} onChange={(event) => setWakeRule(event.target.value)}><option value="">全部规则</option>{data.lines.map((line) => <option key={line.id} value={line.name}>{line.name}</option>)}</Select></Field><Field label="轮次数"><Input type="number" min={1} max={100} value={wakeLimit} onChange={(event) => setWakeLimit(event.target.value)} /></Field></div>
            </Panel>
            <div className="two-column-grid">
              <Panel title="等待复查" description={`${data.timers.length} 项由 Agent 留下的后续检查`} bodyClassName="flush">{data.timers.length ? <div className="schedule-list">{data.timers.map((timer) => <div key={`${timer.rule}:${timer.key}`} className="schedule-row static"><span className="schedule-icon"><Clock3 size={14} /></span><span><strong>{timer.rule} · {timer.key}</strong><small>{timer.about || '预约复查'}{timer.lane ? ` · ${timer.lane}` : ''}</small></span><time>{formatDate(timer.at, true)}</time></div>)}</div> : <EmptyState title="没有等待复查的事项" description="Agent 使用 later 预约的检查会显示在这里。" />}</Panel>
              <Panel title="暂停时跳过的事件" description="最近 20 条，包含已补跑事件" bodyClassName="flush">{data.skipped.length ? <div className="skipped-list">{data.skipped.map((event) => <div key={event.id} className="skipped-row"><span className="mono">#{event.id}</span><div><strong>{event.type} · {event.subject || '无对象'}</strong><p>{event.summary || '无摘要'}</p><small>{event.rules.join('、')} · {formatDate(event.receivedAt, true)}</small></div></div>)}</div> : <EmptyState title="没有跳过的事件" />}</Panel>
            </div>
          </>
        ) : (
          <div className="stack-lg">
            <Panel title="任务规则" description={`${data.lines.length} 条事件或定时规则`} bodyClassName="flush">
              {data.lines.length ? <div className="rule-list">{data.lines.map((line) => <div key={line.id} className="rule-row"><span className="rule-icon">{line.source === 'schedule' ? <CalendarClock size={15} /> : <RefreshCw size={15} />}</span><div className="rule-main"><div className="rule-title"><strong>{line.name}</strong>{line.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}</div><div className="rule-meta">{line.source === 'schedule' ? line.every : `${line.source} · ${line.types.join(', ')}`}{line.next ? <><i />下次 {formatDate(line.next)}</> : null}{line.paused?.skipped?.count ? <><i />跳过 {line.paused.skipped.count} 条</> : null}</div></div><Badge tone={line.paused ? 'amber' : line.totals.running ? 'purple' : 'green'} dot>{line.paused ? '已暂停' : line.totals.running ? '运行中' : '已启用'}</Badge><div className="row-actions"><Button size="sm" variant="ghost" onClick={() => navigate(`/tasks/${encodeURIComponent(line.id)}/edit`)}>编辑</Button><Button size="sm" variant="ghost" disabled={Boolean(line.paused)} onClick={() => void run(line)}><Play size={12} />运行</Button>{capabilities.data?.replay && !line.paused && line.source !== 'schedule' ? <Button size="sm" variant="ghost" onClick={() => openReplay(line)}>补跑</Button> : null}{line.paused?.skipped?.count ? <Button size="sm" variant="ghost" onClick={() => setSkipped(line)}><TimerReset size={12} />跳过</Button> : null}<Button size="sm" variant={line.paused ? 'secondary' : 'ghost'} onClick={() => line.paused ? void resume(line) : navigate(`/tasks?selected=${encodeURIComponent(line.id)}`)}>{line.paused ? <Play size={12} /> : <Pause size={12} />}{line.paused ? '恢复' : '管理'}</Button></div></div>)}</div> : <EmptyState title="还没有规则" description="创建任务后即可配置定时或事件触发。" />}
            </Panel>
            <div className="two-column-grid">
              <Panel title="外部定时任务" description="由其他程序运行，中台只展示" bodyClassName="flush">{data.elsewhere.length ? <div className="schedule-list">{data.elsewhere.map((task) => <div key={task.id} className="schedule-row static"><span className="schedule-icon"><ExternalLink size={14} /></span><span><strong>{task.name}</strong><small>{task.where} · {task.every}{task.model || task.effort ? ` · ${[task.model, task.effort].filter(Boolean).join(' / ')}` : ''}</small></span><time>{formatRelative(task.next, data.now)}</time></div>)}</div> : <EmptyState title="没有外部定时任务" />}</Panel>
              <Panel title="即将执行" description="按上游提供的下一次时间排序" bodyClassName="flush">{data.lines.some((line) => line.next && !line.paused) ? <div className="schedule-list">{data.lines.filter((line) => line.next && !line.paused).sort((a, b) => Date.parse(a.next!) - Date.parse(b.next!)).slice(0, 8).map((line) => <div key={line.id} className="schedule-row static"><span className="schedule-icon"><Clock3 size={14} /></span><span><strong>{line.name}</strong><small>{line.every}</small></span><time>{formatRelative(line.next, data.now)}</time></div>)}</div> : <EmptyState title="暂时没有即将执行的定时任务" />}</Panel>
            </div>
          </div>
        )}
      </QueryState>

      <Dialog open={Boolean(replay)} onClose={() => setReplay(null)} title="补跑暂停事件" description="只补跑所选时间后跳过且尚未补跑的事件；定时规则错过的时刻不能补跑。" size="sm" footer={<><Button onClick={() => setReplay(null)}>取消</Button><Button variant="primary" loading={action.isPending} onClick={() => void doReplay()}>开始补跑</Button></>}><Field label="开始时间" required><Input type="datetime-local" step="0.001" value={since} onChange={(event) => setSince(event.target.value)} /></Field></Dialog>
      <Dialog open={Boolean(skipped)} onClose={() => setSkipped(null)} title="暂停期间跳过的事件" footer={skipped?.paused?.since && capabilities.data?.replay && skipped.source !== 'schedule' && state.data?.lines.some(line => line.id === skipped.id && !line.paused) ? <Button variant="primary" onClick={() => openReplay(skipped, skipped.paused!.since)}>从本次暂停开始补跑</Button> : undefined} description={skipped ? `${skipped.name} · 共 ${skipped.paused?.skipped?.count ?? 0} 条` : undefined} size="lg">{skipped?.paused?.skipped?.events.length ? <div className="skipped-list">{skipped.paused.skipped.events.map((event) => <div key={event.id} className="skipped-row"><span className="mono">#{event.id}</span><div><strong>{event.type} · {event.subject || '无对象'}</strong><p>{event.summary || '无摘要'}</p><small>{formatDate(event.receivedAt, true)}</small></div></div>)}</div> : <EmptyState title="没有跳过的事件" />}</Dialog>
      <JobDialog id={job} onClose={() => setJob(null)} />
    </>
  );
}
