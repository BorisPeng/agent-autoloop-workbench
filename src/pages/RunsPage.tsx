import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { List, Rows3, Search } from 'lucide-react';
import { useHubState } from '../hooks/queries';
import { endpoints } from '../services/api/endpoints';
import { useUiStore } from '../stores/ui.store';
import { PageHeader, Panel, SegmentedControl } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Field';
import { RunStatusBadge } from '../components/ui/StatusBadge';
import { EmptyState } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { durationBetween, formatCost, formatDate, formatTokens } from '../utils/format';
import type { Run, RunState } from '../types/models';
import { usePersistentState } from '../hooks/usePersistentState';

export function RunsPage() {
  const state = useHubState();
  const openDetail = useUiStore((store) => store.openDetail);
  const [params, setParams] = useSearchParams();
  const [older, setOlder] = useState<Run[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [query, setQuery] = usePersistentState('workbench.runs.query', '');
  const [status, setStatus] = usePersistentState<RunState | ''>('workbench.runs.status', '');
  const [agent, setAgent] = usePersistentState('workbench.runs.agent', '');
  const [range, setRange] = usePersistentState('workbench.runs.range', 'all');
  const [view, setView] = usePersistentState<'table' | 'compact'>('workbench.runs.view', 'table');
  const rule = params.get('rule') ?? '';

  useEffect(() => { setNextBefore(state.data?.nextBefore ?? null); }, [state.data?.nextBefore]);
  useEffect(() => {
    const selected = Number(params.get('selected'));
    if (Number.isSafeInteger(selected) && selected > 0) {
      const run = state.data?.runs.find((item) => item.id === selected) ?? older.find((item) => item.id === selected);
      openDetail({ type: 'run', id: selected, payload: run });
    }
  }, [params, openDetail, state.data, older]);

  const runs = useMemo(() => {
    const all = [...(state.data?.runs ?? []), ...older];
    const seen = new Set<number>();
    const now = state.data ? Date.parse(state.data.now) : Date.now();
    const cutoff = range === 'today' ? now - 86_400_000 : range === 'week' ? now - 7 * 86_400_000 : 0;
    const keyword = query.trim().toLowerCase();
    return all.filter((run) => {
      if (seen.has(run.id)) return false;
      seen.add(run.id);
      if (rule && run.rule !== rule) return false;
      if (status && run.state !== status) return false;
      if (agent && run.agent !== agent) return false;
      if (cutoff && Date.parse(run.createdAt) < cutoff) return false;
      return !keyword || `${run.id} ${run.rule} ${run.agent} ${run.summary} ${run.error}`.toLowerCase().includes(keyword);
    });
  }, [state.data, older, query, status, agent, range, rule]);

  const loadMore = async () => {
    if (!nextBefore) return;
    setLoadingMore(true);
    try {
      const page = await endpoints.state(nextBefore);
      setOlder((current) => [...current, ...page.runs]);
      setNextBefore(page.nextBefore);
    } finally { setLoadingMore(false); }
  };

  return (
    <>
      <PageHeader eyebrow="Runs" title="运行记录" description="查看每一轮的真实状态、结果、事件来源和已上报用量。" actions={<SegmentedControl value={view} onChange={setView} options={[{ value: 'table', label: '表格', icon: <Rows3 size={12} /> }, { value: 'compact', label: '紧凑列表', icon: <List size={12} /> }]} />} />
      <QueryState query={state}>
        {(data) => (
          <>
            <div className="list-toolbar standalone wrap">
              <div className="search-field"><Search size={14} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索运行 ID、规则、Agent 或结果" aria-label="搜索运行记录" /></div>
              <Select value={status} onChange={(event) => setStatus(event.target.value as RunState | '')} aria-label="运行状态"><option value="">所有状态</option><option value="claimed">运行中</option><option value="queued">排队中</option><option value="done">已完成</option><option value="failed">失败</option><option value="cancelled">已停止</option><option value="unknown">状态未知</option></Select>
              <Select value={agent} onChange={(event) => setAgent(event.target.value)} aria-label="Agent"><option value="">所有 Agent</option>{data.agents.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
              <Select value={range} onChange={(event) => setRange(event.target.value)} aria-label="时间范围"><option value="all">全部时间</option><option value="today">最近 24 小时</option><option value="week">最近 7 天</option></Select>
              {rule ? <Button size="sm" variant="ghost" onClick={() => { const next = new URLSearchParams(params); next.delete('rule'); setParams(next); }}>清除规则筛选：{rule}</Button> : null}
            </div>
            <Panel bodyClassName="flush">
              {runs.length ? view === 'table' ? <div className="run-table"><div className="run-table-head"><span>运行</span><span>状态</span><span>Agent</span><span>开始时间</span><span>时长</span><span>Token</span><span>费用</span></div>{runs.map((run) => <button key={run.id} className="run-table-row" onClick={() => { openDetail({ type: 'run', id: run.id, payload: run }); const next = new URLSearchParams(params); next.set('selected', String(run.id)); setParams(next); }}><span className="run-table-name"><strong>{run.rule}</strong><small className="mono">#{run.id} · {run.summary || run.error || '无结果摘要'}</small></span><span><RunStatusBadge state={run.state} waitingQuota={run.state === 'queued' && Boolean(data.agents.find((item) => item.id === run.agent)?.limited)} /></span><span>{run.agent}</span><span>{formatDate(run.claimedAt || run.createdAt)}</span><span>{durationBetween(run.claimedAt, run.finishedAt)}</span><span>{formatTokens(run.usage?.input === undefined && run.usage?.output === undefined ? undefined : (run.usage?.input ?? 0) + (run.usage?.output ?? 0))}</span><span>{formatCost(run.usage?.cost)}</span></button>)}</div> : <div className="compact-runs">{runs.map((run) => <button key={run.id} className="compact-run" onClick={() => openDetail({ type: 'run', id: run.id, payload: run })}><span className="mono">#{run.id}</span><span className="compact-run-main"><strong>{run.rule}</strong><small>{run.summary || run.error || run.agent}</small></span><span>{formatDate(run.createdAt)}</span><RunStatusBadge state={run.state} /></button>)}</div> : <EmptyState title={query || status || agent || rule ? '没有匹配的运行记录' : '还没有运行记录'} description="任务运行后，这里会显示真实状态、结果和用量。" />}
              {nextBefore ? <div className="load-more"><Button loading={loadingMore} onClick={() => void loadMore()}>加载更早记录</Button></div> : runs.length ? <div className="load-more muted">没有更多记录</div> : null}
            </Panel>
          </>
        )}
      </QueryState>
    </>
  );
}
