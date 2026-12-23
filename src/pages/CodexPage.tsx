import { ArrowUpRight, Clock3, Play, Plus, RefreshCw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useHubState, useCapabilities, useActionMutation } from '../hooks/queries';
import { readRulesDocument } from '../services/api/endpoints';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, InlineNotice } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { useUiStore } from '../stores/ui.store';
import { formatDate, formatRelative } from '../utils/format';

export function CodexPage() {
  const state = useHubState();
  const capabilities = useCapabilities();
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  const action = useActionMutation();
  const toast = useUiStore((store) => store.toast);
  const navigate = useNavigate();

  const run = async (name: string) => {
    if (!window.confirm('立即续跑会向原会话发送消息。请确认没有其他程序正在使用同一个会话。')) return;
    try { await action.mutateAsync({ kind: 'run', id: name, data: { reason: '工作台手动续跑' } }); toast({ title: '已请求续跑', tone: 'success' }); }
    catch (error) { toast({ title: '续跑失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };

  return (
    <>
      <PageHeader eyebrow="Codex threads" title="Codex 会话续跑" description="管理绑定到本机 Codex 原会话的定时续跑任务。" actions={<Button variant="primary" disabled={!capabilities.data?.codexThread} onClick={() => { window.location.hash = '#/tasks/new?thread='; }}><Plus size={14} />新建续跑</Button>} />
      {capabilities.data && !capabilities.data.codexThread ? <InlineNotice tone="warning" title="当前中台不支持 Codex 会话续跑">请更新 Agent Autoloop 中台后再使用此功能。</InlineNotice> : null}
      <QueryState query={state}>
        {(data) => {
          const threads = (rules.data?.data.rules ?? []).filter((rule) => rules.data?.data.agents[rule.to]?.use === 'codex-thread');
          return <Panel title="已绑定会话" description={`${threads.length} 个定时续跑任务`} bodyClassName="flush">{threads.length ? <div className="thread-list">{threads.map((rule) => {
            const agent = rules.data?.data.agents[rule.to];
            const line = data.lines.find((item) => item.id === rule.name);
            const live = data.agents.find((item) => item.id === rule.to);
            const threadId = agent?.command?.[0] ?? '';
            return <div key={rule.name} className="thread-row"><div className="thread-head"><div><div className="thread-title"><span className="thread-symbol"><RefreshCw size={15} /></span><strong>{rule.name}</strong><Badge tone={line?.paused ? 'amber' : 'green'} dot>{line?.paused ? '已暂停' : '已启用'}</Badge></div><p>{rule.prompt || '没有续跑消息'}</p></div><div className="row-actions"><Button size="sm" variant="ghost" onClick={() => navigate(`/tasks/${encodeURIComponent(rule.name)}/edit`)}>编辑</Button><Button size="sm" disabled={Boolean(line?.paused)} onClick={() => void run(rule.name)}><Play size={12} />立即续跑</Button></div></div><dl className="thread-facts"><div><dt>会话 ID</dt><dd className="mono">{threadId}</dd></div><div><dt>工作目录</dt><dd className="mono">{rule.cwd}</dd></div><div><dt>周期</dt><dd>{line?.every || '事件触发'}</dd></div><div><dt>下次执行</dt><dd>{line?.next ? formatDate(line.next, true) : '—'}</dd></div><div><dt>最近活动</dt><dd>{formatRelative(live?.seenAt, data.now)}</dd></div><div><dt>额度恢复</dt><dd>{live?.limited ? formatDate(live.limited.until, true) : '当前未受限'}</dd></div></dl>{live?.limited ? <InlineNotice tone="warning" title="额度受限">{live.limited.reason}</InlineNotice> : null}<Button variant="ghost" size="sm" onClick={() => navigate(`/runs?rule=${encodeURIComponent(rule.name)}`)}>查看相关运行<ArrowUpRight size={12} /></Button></div>;
          })}</div> : <EmptyState icon={<Clock3 size={20} />} title="还没有绑定 Codex 会话" description="粘贴已有会话 ID，设置消息与周期即可定时续跑。" action={<Button variant="primary" size="sm" onClick={() => { window.location.hash = '#/tasks/new?thread='; }}><Plus size={13} />新建续跑</Button>} />}</Panel>;
        }}
      </QueryState>
    </>
  );
}
