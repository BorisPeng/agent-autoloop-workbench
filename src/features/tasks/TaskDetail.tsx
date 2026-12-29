import { useEffect, useState } from 'react';
import { ArrowUpRight, CalendarClock, Copy, History, Pause, Play, Settings2, TimerReset } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { RuleLine } from '../../types/models';
import { readRulesDocument } from '../../services/api/endpoints';
import { useActionMutation, useHubState } from '../../hooks/queries';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Dialog } from '../../components/ui/Dialog';
import { Field, Input } from '../../components/ui/Field';
import { RunRows } from '../../components/data-display/RunRows';
import { useUiStore } from '../../stores/ui.store';
import { formatDate, formatNumber } from '../../utils/format';

export function TaskDetail({ line }: { line: RuleLine }) {
  const [runOpen, setRunOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [reason, setReason] = useState('');
  const [pauseReason, setPauseReason] = useState('');
  const [until, setUntil] = useState('');
  const action = useActionMutation<{ paused?: { skipped?: { count?: number } } }>();
  const state = useHubState();
  const toast = useUiStore((store) => store.toast);
  const close = useUiStore((store) => store.closeDetail);
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  const config = rules.data?.data.rules.find((rule) => rule.name === line.name);
  const agent = rules.data?.data.agents[line.agent];
  const runs = state.data?.runs.filter((run) => run.rule === line.name).slice(0, 5) ?? [];

  useEffect(() => {
    if (params.get('selected') === line.name) return;
    const next = new URLSearchParams(params);
    next.set('selected', line.name);
    setParams(next, { replace: true });
  }, [line.name, params, setParams]);

  const runNow = async () => {
    try {
      await action.mutateAsync({ kind: 'run', id: line.id, data: { ...(subject.trim() ? { subject: subject.trim() } : {}), ...(reason.trim() ? { reason: reason.trim() } : {}) } });
      setRunOpen(false);
      setSubject('');
      setReason('');
      toast({ title: '已请求立即运行', tone: 'success' });
    } catch (error) {
      toast({ title: '运行失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
    }
  };

  const pause = async () => {
    try {
      await action.mutateAsync({ kind: 'pause', id: line.id, data: { ...(pauseReason.trim() ? { reason: pauseReason.trim() } : {}), ...(until ? { until: new Date(until).toISOString() } : {}) } });
      setPauseOpen(false);
      setPauseReason('');
      setUntil('');
      toast({ title: '规则已暂停', tone: 'success' });
    } catch (error) {
      toast({ title: '暂停失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
    }
  };

  const resume = async () => {
    try {
      const result = await action.mutateAsync({ kind: 'resume', id: line.id, data: {} });
      toast({ title: '规则已恢复', description: result.paused?.skipped?.count ? `${result.paused.skipped.count} 条暂停事件可在调度页补跑` : undefined, tone: 'success' });
    } catch (error) {
      toast({ title: '恢复失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' });
    }
  };

  return (
    <div className="task-detail">
      <div className="detail-title-row"><div><div className="detail-kicker"><Badge tone={line.paused ? 'amber' : 'green'} dot>{line.paused ? '已暂停' : '已启用'}</Badge>{line.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}</div><h3>{line.name}</h3></div></div>
      <div className="detail-actions wrap">
        <Button variant="primary" size="sm" disabled={Boolean(line.paused)} onClick={() => setRunOpen(true)}><Play size={13} />立即运行</Button>
        <Button size="sm" onClick={() => navigate(`/tasks/${encodeURIComponent(line.id)}/edit`)}><Settings2 size={13} />编辑</Button>
        <Button size="sm" onClick={() => navigate(`/tasks/new?from=${encodeURIComponent(line.id)}`)}><Copy size={13} />复制</Button>
        <Button size="sm" variant={line.paused ? 'secondary' : 'danger'} onClick={() => line.paused ? void resume() : setPauseOpen(true)}>{line.paused ? <Play size={13} /> : <Pause size={13} />}{line.paused ? '恢复' : '暂停'}</Button>
      </div>

      <dl className="detail-facts">
        <div><dt>执行 Agent</dt><dd>{agent?.name || line.agent}</dd></div>
        <div><dt>工作目录</dt><dd className="mono">{config?.cwd || '读取中…'}</dd></div>
        <div><dt>模型 / 强度</dt><dd>{agent?.model || '程序默认'}{agent?.effort ? ` · ${agent.effort}` : ''}</dd></div>
        <div><dt>触发方式</dt><dd>{line.source === 'schedule' ? <><CalendarClock size={12} />{line.every || line.next || '定时'}</> : `${line.source} · ${line.types.join(', ')}`}</dd></div>
        <div><dt>下次执行</dt><dd>{line.next ? formatDate(line.next, true) : '事件触发'}</dd></div>
        {config?.doneRequiresReceipt && <div><dt>完成回执</dt><dd>必须提交</dd></div>}
        <div><dt>并发组</dt><dd>{line.group || line.name}{config?.parallel ? ` · ${config.parallel} 个事项` : ''}</dd></div>
        <div><dt>快照内轮次</dt><dd>{formatNumber(line.totals.running + line.totals.queued + line.totals.done + line.totals.nothing + line.totals.unknown)} 轮</dd></div>
      </dl>

      {config?.prompt ? <section className="detail-section"><h4>任务目标</h4><div className="detail-prose">{config.prompt}</div></section> : null}
      {line.paused ? <section className="detail-section"><h4>暂停信息</h4><div className="detail-prose">{line.paused.reason || '未填写原因'}<br /><span className="muted">始于 {formatDate(line.paused.since, true)}{line.paused.until ? ` · 自动恢复 ${formatDate(line.paused.until, true)}` : ''}</span></div>{line.paused.skipped?.count ? <Button size="sm" variant="ghost" onClick={() => navigate('/schedules')}><TimerReset size={13} />查看 {line.paused.skipped.count} 条跳过事件<ArrowUpRight size={12} /></Button> : null}</section> : null}
      <section className="detail-section"><div className="detail-section-head"><h4>相关运行</h4><Button variant="ghost" size="sm" onClick={() => navigate(`/runs?rule=${encodeURIComponent(line.name)}`)}><History size={13} />全部记录</Button></div><RunRows runs={runs} agents={state.data?.agents} compact now={state.data?.now} /></section>

      <Dialog open={runOpen} onClose={() => setRunOpen(false)} title="立即运行任务" description="将通过现有中台队列启动一轮，不会绕过暂停或并发限制。" size="sm" footer={<><Button onClick={() => setRunOpen(false)}>取消</Button><Button variant="primary" loading={action.isPending} onClick={() => void runNow()}>运行</Button></>}>
        <Field label="对象（可选）" hint="并行规则的事项标识"><Input value={subject} onChange={(event) => setSubject(event.target.value)} /></Field>
        <Field label="运行说明（可选）"><Input value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
      </Dialog>
      <Dialog open={pauseOpen} onClose={() => setPauseOpen(false)} title="暂停任务" description="暂停期间不会接收新事件；已经运行的轮次继续执行。" size="sm" footer={<><Button onClick={() => setPauseOpen(false)}>取消</Button><Button variant="danger" loading={action.isPending} onClick={() => void pause()}>暂停</Button></>}>
        <Field label="原因（可选）"><Input value={pauseReason} onChange={(event) => setPauseReason(event.target.value)} /></Field>
        <Field label="自动恢复时间（可选）"><Input type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} /></Field>
      </Dialog>
    </div>
  );
}
