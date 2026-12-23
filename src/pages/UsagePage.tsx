import { useMemo, useState } from 'react';
import { BarChart3, CircleDollarSign, Coins, DatabaseZap, Info, TriangleAlert } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useHubState } from '../hooks/queries';
import { readRulesDocument } from '../services/api/endpoints';
import { PageHeader, Panel, SegmentedControl } from '../components/ui/Layout';
import { Metric } from '../components/data-display/Metric';
import { QueryState } from '../components/data-display/QueryState';
import { InlineNotice } from '../components/ui/Feedback';
import { Badge } from '../components/ui/Badge';
import { formatCost, formatNumber, formatTokens } from '../utils/format';

export function UsagePage() {
  const state = useHubState();
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  const [range, setRange] = useState<'today' | 'week'>('today');
  const rows = useMemo(() => {
    const all = state.data?.runs ?? [];
    const cutoff = Date.parse(state.data?.now ?? '') - (range === 'today' ? 86_400_000 : 7 * 86_400_000);
    return all.filter((run) => run.finishedAt && Date.parse(run.finishedAt) >= cutoff);
  }, [state.data, range]);

  return <>
    <PageHeader eyebrow="Usage" title="模型与用量" description="区分输入、输出、缓存、已上报费用与未上报用量。" actions={<SegmentedControl value={range} onChange={setRange} options={[{ value: 'today', label: '最近 24 小时' }, { value: 'week', label: '最近 7 天' }]} />} />
    <InlineNotice tone="info" title="只展示真实上报数据">供应商实际余额和历史趋势接口尚未接入，因此不会显示虚构额度或趋势图。</InlineNotice>
    <QueryState query={state}>{(data) => {
      const spending = range === 'today' ? data.spending.today : data.spending.week;
      const loadedInput = rows.reduce((sum, run) => sum + (run.usage?.input ?? 0), 0);
      const loadedOutput = rows.reduce((sum, run) => sum + (run.usage?.output ?? 0), 0);
      const loadedCached = rows.reduce((sum, run) => sum + (run.usage?.cached ?? 0), 0);
      const loadedCost = rows.reduce((sum, run) => sum + (run.usage?.cost ?? 0), 0);
      const maxAgent = Math.max(1, ...data.agents.map((agent) => agent.totals.usage.input + agent.totals.usage.output));
      return <>
        <div className="metric-grid">
          <Metric label="总 Token" value={formatTokens(spending.tokens)} hint={`${formatNumber(spending.rounds)} 轮已结束`} icon={<Coins size={15} />} tone="purple" />
          <Metric label="缓存读取" value={formatTokens(spending.cached)} hint="已上报缓存 Token" icon={<DatabaseZap size={15} />} tone="blue" />
          <Metric label="已上报费用" value={formatCost(spending.cost)} hint={`${formatNumber(spending.missingCost)} 轮未上报费用`} icon={<CircleDollarSign size={15} />} tone="green" />
          <Metric label="未上报用量" value={formatNumber(spending.missingTokens)} hint="缺失值不会按零计算" icon={<TriangleAlert size={15} />} tone="amber" />
        </div>
        <div className="usage-layout">
          <Panel title="按 Agent 汇总" description="上游状态中的累计已上报用量" bodyClassName="flush"><div className="agent-usage-list">{data.agents.map((agent) => { const tokens = agent.totals.usage.input + agent.totals.usage.output; const model = rules.data?.data.agents[agent.id]?.model; return <div key={agent.id} className="agent-usage-row"><div className="agent-usage-head"><span><strong>{agent.name}</strong><small>{model || agent.use}</small></span><span>{formatTokens(tokens)}</span></div><div className="usage-bar"><span style={{ width: `${Math.max(2, tokens / maxAgent * 100)}%` }} /></div><div className="agent-usage-meta"><span>输入 {formatTokens(agent.totals.usage.input)}</span><span>输出 {formatTokens(agent.totals.usage.output)}</span><span>费用 {formatCost(agent.totals.usage.cost)}</span></div></div>; })}</div></Panel>
          <Panel title="已加载轮次明细" description={`${rows.length} 轮 · 仅当前快照范围`} bodyClassName="flush"><div className="usage-detail-table"><div className="usage-detail-head"><span>运行</span><span>输入</span><span>输出</span><span>缓存</span><span>费用</span></div>{rows.slice(0, 20).map((run) => <div key={run.id} className="usage-detail-row"><span><strong>{run.rule}</strong><small className="mono">#{run.id}</small></span><span>{formatTokens(run.usage?.input)}</span><span>{formatTokens(run.usage?.output)}</span><span>{formatTokens(run.usage?.cached)}</span><span>{formatCost(run.usage?.cost)}</span></div>)}</div>{!rows.length ? <div className="muted empty-detail">当前范围没有已结束轮次。</div> : null}<div className="usage-loaded-summary"><BarChart3 size={14} /><span>已加载合计：输入 {formatTokens(loadedInput)} · 输出 {formatTokens(loadedOutput)} · 缓存 {formatTokens(loadedCached)} · 费用 {formatCost(loadedCost)}</span></div></Panel>
        </div>
        <Panel title="口径说明"><div className="definition-grid"><div><Info size={14} /><strong>Token</strong><p>输入与输出分开保留；缓存读取是额外维度，不重复计入总 Token。</p></div><div><Info size={14} /><strong>费用</strong><p>只汇总 Agent 实际上报的 cost；未上报费用单独计数。</p></div><div><Info size={14} /><strong>额度</strong><p>Agent 受限时间来自中台；供应商余额未接入时不展示数字。</p></div></div></Panel>
      </>;
    }}</QueryState>
  </>;
}
