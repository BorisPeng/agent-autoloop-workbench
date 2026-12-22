import { useState } from 'react';
import { ArrowUpRight, Copy, History, Play, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Run } from '../../types/models';
import { useActionMutation, useHubState } from '../../hooks/queries';
import { Button } from '../../components/ui/Button';
import { RunStatusBadge } from '../../components/ui/StatusBadge';
import { Badge } from '../../components/ui/Badge';
import { Dialog } from '../../components/ui/Dialog';
import { useUiStore } from '../../stores/ui.store';
import { durationBetween, formatCost, formatDate, formatNumber, formatTokens } from '../../utils/format';
import { RunWhy } from './RunWhy';

export function RunDetail({ run }: { run: Run }) {
  const state = useHubState();
  const action = useActionMutation();
  const toast = useUiStore((store) => store.toast);
  const navigate = useNavigate();
  const [rerunOpen, setRerunOpen] = useState(false);
  const active = ['queued', 'claimed', 'unknown'].includes(run.state);
  const agent = state.data?.agents.find((item) => item.id === run.agent);
  const waitingQuota = run.state === 'queued' && Boolean(agent?.limited);

  const copy = async (value: string, label: string) => {
    await navigator.clipboard.writeText(value);
    toast({ title: `${label}已复制`, tone: 'success' });
  };
  const cancel = async () => {
    if (!window.confirm(`确定停止第 ${run.id} 轮？已经产生的副作用不会自动回滚。`)) return;
    try { await action.mutateAsync({ kind: 'cancel', id: run.id, data: {} }); toast({ title: '已请求停止', tone: 'success' }); }
    catch (error) { toast({ title: '停止失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  const rerun = async () => {
    try { await action.mutateAsync({ kind: 'run', id: run.rule, data: { reason: `从运行 #${run.id} 重新运行` } }); setRerunOpen(false); toast({ title: '已请求重新运行', tone: 'success' }); }
    catch (error) { toast({ title: '运行失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };

  return (
    <div className="run-detail">
      <div className="detail-title-row"><div><div className="detail-kicker"><RunStatusBadge state={run.state} waitingQuota={waitingQuota} />{run.stopping ? <Badge tone="amber">正在停止</Badge> : null}{run.manual ? <Badge>手动触发</Badge> : null}</div><h3>{run.rule}</h3></div><button className="copy-id mono" onClick={() => void copy(String(run.id), '运行 ID')}><span>#{run.id}</span><Copy size={12} /></button></div>
      <div className="detail-prose">{run.summary || run.error || '这一轮尚未返回结果。'}</div>
      <div className="detail-actions wrap">
        {active ? <Button variant="danger" size="sm" onClick={() => void cancel()}><Square size={12} />停止运行</Button> : <Button size="sm" onClick={() => setRerunOpen(true)}><Play size={12} />重新运行</Button>}
        {run.session || run.link.startsWith('codex://threads/') ? <Button variant="ghost" size="sm" onClick={() => navigate(`/tasks/new?thread=${encodeURIComponent(run.session || run.link)}`)}>定时续跑此会话</Button> : null}
        <Button variant="ghost" size="sm" onClick={() => navigate(`/tasks?selected=${encodeURIComponent(run.rule)}`)}><ArrowUpRight size={12} />相关任务</Button>
      </div>
      <dl className="detail-facts">
        <div><dt>运行 ID</dt><dd className="mono">#{run.id}</dd></div>
        <div><dt>执行 Agent</dt><dd>{agent?.name || run.agent}</dd></div>
        <div><dt>创建时间</dt><dd>{formatDate(run.createdAt, true)}</dd></div>
        <div><dt>开始时间</dt><dd>{formatDate(run.claimedAt, true)}</dd></div>
        <div><dt>结束时间</dt><dd>{formatDate(run.finishedAt, true)}</dd></div>
        <div><dt>运行时长</dt><dd>{durationBetween(run.claimedAt, run.finishedAt)}</dd></div>
        <div><dt>尝试次数</dt><dd>{run.attempts + 1}</dd></div>
        {run.notBefore ? <div><dt>最早重试</dt><dd>{formatDate(run.notBefore, true)}</dd></div> : null}
        {run.session ? <div><dt>会话</dt><dd className="mono">{run.session}</dd></div> : null}
      </dl>
      {run.error ? <div className="error-box">{run.error}</div> : null}
      <section className="detail-section"><h4>用量</h4><div className="usage-summary"><div><span>输入 Token</span><strong>{formatTokens(run.usage?.input)}</strong></div><div><span>输出 Token</span><strong>{formatTokens(run.usage?.output)}</strong></div><div><span>缓存读取</span><strong>{formatTokens(run.usage?.cached)}</strong></div><div><span>已上报费用</span><strong>{formatCost(run.usage?.cost)}</strong></div></div>{!run.usage ? <p className="field-hint">这一轮没有上报用量，缺失值不会按零计算。</p> : null}</section>
      {run.events.length ? <section className="detail-section"><h4>触发事件</h4><div className="event-timeline">{run.events.map((event, index) => <div key={`${event.type}-${index}`}><span className="event-dot" /><div><strong>{event.type}</strong><p>{event.summary || event.subject || '无摘要'}</p><small>{event.source} · {event.subject || '无对象'}</small></div></div>)}</div></section> : null}
      <section className="detail-section"><div className="detail-section-head"><h4><History size={14} />执行时间线</h4></div><RunWhy runId={run.id} /><p className="field-hint">时间线来自上游 `why`，不包含模型内部思考内容。</p></section>
      <Dialog open={rerunOpen} onClose={() => setRerunOpen(false)} title="重新运行任务" description="会使用当前任务配置创建新一轮，不会复用这一轮的会话。" size="sm" footer={<><Button onClick={() => setRerunOpen(false)}>取消</Button><Button variant="primary" loading={action.isPending} onClick={() => void rerun()}>运行</Button></>}><p className="detail-prose">任务：{run.rule}<br />原运行：#{run.id} · {formatNumber(run.attempts + 1)} 次尝试</p></Dialog>
    </div>
  );
}
