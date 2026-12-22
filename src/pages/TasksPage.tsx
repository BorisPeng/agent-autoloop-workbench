import { useEffect, useMemo, useState } from 'react';
import { List, Network, Plus, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useHubState } from '../hooks/queries';
import { useUiStore } from '../stores/ui.store';
import { PageHeader, Panel, SegmentedControl } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { formatDate } from '../utils/format';
import { usePersistentState } from '../hooks/usePersistentState';

type View = 'list' | 'agent';
type StatusFilter = 'all' | 'active' | 'paused' | 'running' | 'queued';

export function TasksPage() {
  const state = useHubState();
  const openDetail = useUiStore((store) => store.openDetail);
  const [params] = useSearchParams();
  const [query, setQuery] = usePersistentState('workbench.tasks.query', '');
  const [status, setStatus] = usePersistentState<StatusFilter>('workbench.tasks.status', 'all');
  const [agent, setAgent] = usePersistentState('workbench.tasks.agent', '');
  const [view, setView] = usePersistentState<View>('workbench.tasks.view', 'list');

  const lines = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return (state.data?.lines ?? []).filter((line) => {
      if (keyword && !`${line.name} ${line.id} ${line.agent} ${line.tags.join(' ')}`.toLowerCase().includes(keyword)) return false;
      if (agent && line.agent !== agent) return false;
      if (status === 'paused' && !line.paused) return false;
      if (status === 'active' && line.paused) return false;
      if (status === 'running' && !line.totals.running) return false;
      if (status === 'queued' && !line.totals.queued) return false;
      return true;
    });
  }, [state.data, query, status, agent]);

  useEffect(() => {
    const selected = params.get('selected');
    if (!selected || !state.data) return;
    const line = state.data.lines.find((item) => item.id === selected);
    if (line) openDetail({ type: 'task', id: line.id, payload: line });
  }, [params, state.data, openDetail]);

  return (
    <>
      <PageHeader eyebrow="Tasks" title="任务与规则" description="任务配置、运行状态和执行轮次分开管理。" actions={<Button variant="primary" onClick={() => { window.location.hash = '#/tasks/new'; }}><Plus size={14} />新建任务</Button>} />
      <QueryState query={state}>
        {(data) => (
          <>
            <div className="list-toolbar standalone">
              <div className="search-field"><Search size={14} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索任务、Agent 或标签" aria-label="搜索任务" /></div>
              <Select value={status} onChange={(event) => setStatus(event.target.value as StatusFilter)} aria-label="按状态筛选"><option value="all">所有状态</option><option value="active">已启用</option><option value="paused">已暂停</option><option value="running">运行中</option><option value="queued">排队中</option></Select>
              <Select value={agent} onChange={(event) => setAgent(event.target.value)} aria-label="按 Agent 筛选"><option value="">所有 Agent</option>{data.agents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
              <SegmentedControl value={view} onChange={setView} options={[{ value: 'list', label: '列表', icon: <List size={12} /> }, { value: 'agent', label: '按 Agent', icon: <Network size={12} /> }]} />
            </div>
            <Panel bodyClassName="flush">
              {lines.length ? view === 'list' ? <div className="task-table"><div className="task-table-head"><span>任务</span><span>状态</span><span>Agent</span><span>触发方式</span><span>下次执行</span><span>运行</span></div>{lines.map((line) => <button key={line.id} className="task-table-row" onClick={() => openDetail({ type: 'task', id: line.id, payload: line })}><span className="task-name"><strong>{line.name}</strong><small>{line.tags.join(' · ') || line.id}</small></span><span><Badge tone={line.paused ? 'amber' : line.totals.running ? 'purple' : 'green'} dot>{line.paused ? '已暂停' : line.totals.running ? '运行中' : line.totals.queued ? '排队中' : '已启用'}</Badge></span><span>{data.agents.find((item) => item.id === line.agent)?.name || line.agent}</span><span>{line.source === 'schedule' ? line.every || '定时' : `${line.source} · ${line.types.join(', ')}`}</span><span>{line.next ? formatDate(line.next) : '事件触发'}</span><span className="task-counts">{line.totals.running > 0 ? <b>{line.totals.running} 运行</b> : null}{line.totals.queued > 0 ? <b>{line.totals.queued} 排队</b> : null}{line.totals.done > 0 ? <span>{line.totals.done} 完成</span> : null}</span></button>)}</div> : <div className="agent-groups">{data.agents.map((item) => { const group = lines.filter((line) => line.agent === item.id); return group.length ? <section key={item.id} className="agent-group"><header><span className="agent-avatar"><span className="status-dot" /></span><div><strong>{item.name}</strong><small>{item.worker} · {group.length} 个任务</small></div></header><div>{group.map((line) => <button key={line.id} className="agent-task-row" onClick={() => openDetail({ type: 'task', id: line.id, payload: line })}><span><strong>{line.name}</strong><small>{line.source === 'schedule' ? line.every : line.types.join(', ')}</small></span><Badge tone={line.paused ? 'amber' : 'green'}>{line.paused ? '已暂停' : '已启用'}</Badge></button>)}</div></section> : null; })}</div> : <EmptyState title={query || status !== 'all' || agent ? '没有匹配的任务' : '还没有任务'} description={query || status !== 'all' || agent ? '尝试调整搜索或筛选条件。' : '创建第一个任务，让 Agent 按规则自动执行。'} action={<Button variant="primary" size="sm" onClick={() => { window.location.hash = '#/tasks/new'; }}><Plus size={13} />新建任务</Button>} />}
            </Panel>
          </>
        )}
      </QueryState>
    </>
  );
}
