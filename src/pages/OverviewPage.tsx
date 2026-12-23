import { Activity, ArrowRight, CalendarClock, CheckCircle2, CircleDollarSign, Clock3, Inbox, ListTodo, TriangleAlert, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useHubState, useHealth } from '../hooks/queries';
import { useRealtimeStore } from '../stores/realtime.store';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { EmptyState, InlineNotice } from '../components/ui/Feedback';
import { Metric } from '../components/data-display/Metric';
import { RunRows } from '../components/data-display/RunRows';
import { AgentRows } from '../components/data-display/AgentRows';
import { QueryState } from '../components/data-display/QueryState';
import { formatCost, formatNumber, formatRelative, formatTokens } from '../utils/format';

export function OverviewPage() {
  const state = useHubState();
  const health = useHealth();
  const streamStatus = useRealtimeStore((store) => store.status);
  const navigate = useNavigate();

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="工作概览"
        description="多 Agent 协同的本地自动化工作台"
        actions={<><Button onClick={() => state.refetch()}>刷新</Button><Button variant="primary" onClick={() => navigate('/tasks/new')}><ListTodo size={14} />新建任务</Button></>}
      />
      <QueryState query={state}>
        {(data) => {
          const active = data.runs.filter((run) => ['claimed', 'queued', 'unknown'].includes(run.state));
          const upcoming = [

            ...data.lines.filter((line) => line.next && !line.paused).map((line) => ({ id: `line:${line.id}`, name: line.name, at: line.next!, kind: '规则调度' })),

            ...data.timers.map((timer) => ({ id: `timer:${timer.rule}:${timer.key}`, name: `${timer.rule} · ${timer.key}`, at: timer.at, kind: 'Agent 复查' })),

          ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, 5);

          const failures = data.runs.filter((run) => run.state === 'failed' || run.state === 'unknown').slice(0, 4);

          const limited = data.agents.filter((agent) => agent.limited);

          const spending = data.spending.today;

          return (

            <>

              {streamStatus === 'offline' ? <InlineNotice tone="danger" title="实时连接已中断" action={<Button size="sm" onClick={() => state.refetch()}>重试</Button>}>页面显示的是最后一次成功缓存，正在自动重连。</InlineNotice> : null}

              {health.data && !health.data.ok ? <InlineNotice tone="warning" title="中台健康检查未通过">工作台服务可用，但上游中台报告异常。</InlineNotice> : null}



              <div className="metric-grid">

                <Metric label="运行中任务" value={formatNumber(data.totals.running)} hint={`${formatNumber(data.totals.queued)} 轮排队 · ${formatNumber(data.totals.retrying)} 轮等待重试`} icon={<Activity size={15} />} tone="purple" />

                <Metric label="待处理事项" value={formatNumber(data.totals.attention)} hint={data.totals.attention ? '需要你的决定或确认' : '当前没有待处理卡片'} icon={<Inbox size={15} />} tone="amber" />

                <Metric label="今日完成" value={formatNumber(data.totals.doneToday)} hint={`系统时区 ${data.timezone}`} icon={<CheckCircle2 size={15} />} tone="green" />

                <Metric label="今日 Token" value={formatTokens(spending.tokens)} hint={`${formatNumber(spending.missingTokens)} 轮未上报用量 · ${formatCost(spending.cost)}`} icon={<Zap size={15} />} tone="blue" />

              </div>



              <div className="overview-grid">

                <div className="overview-column">

                  <Panel title="运行中任务" description={`${active.length} 轮正在进行或等待`} action={<Button variant="ghost" size="sm" onClick={() => navigate('/runs')}>查看全部<ArrowRight size={12} /></Button>} bodyClassName="flush">

                    <RunRows runs={active.slice(0, 6)} agents={data.agents} compact now={data.now} emptyTitle="当前没有运行中的任务" emptyDescription="排队或运行中的轮次会实时显示在这里。" />

                  </Panel>

                  <Panel title="最近运行" description="真实运行状态与结果" action={<Button variant="ghost" size="sm" onClick={() => navigate('/runs')}>运行记录<ArrowRight size={12} /></Button>} bodyClassName="flush">

                    <RunRows runs={data.runs.slice(0, 6)} agents={data.agents} compact now={data.now} />

                  </Panel>

                  <Panel title="即将执行" description="规则调度与 Agent 预约复查" action={<Button variant="ghost" size="sm" onClick={() => navigate('/schedules')}>调度管理<ArrowRight size={12} /></Button>} bodyClassName="flush">

                    {upcoming.length ? <div className="schedule-list">{upcoming.map((item) => <button key={item.id} className="schedule-row" onClick={() => navigate('/schedules')}><span className="schedule-icon"><CalendarClock size={14} /></span><span><strong>{item.name}</strong><small>{item.kind}</small></span><time>{formatRelative(item.at, data.now)}</time></button>)}</div> : <EmptyState title="暂时没有即将执行的安排" description="新的定时规则或预约复查会显示在这里。" />}

                  </Panel>

                </div>



                <div className="overview-column">

                  <Panel title="待处理事项" description={`${data.cards.length} 项等待处理`} action={<Button variant="ghost" size="sm" onClick={() => navigate('/inbox')}>收件箱<ArrowRight size={12} /></Button>} bodyClassName="flush">

                    {data.cards.length ? <div className="attention-list">{data.cards.slice(0, 4).map((card) => <button key={card.id} className="attention-row" onClick={() => navigate('/inbox')}><span className="attention-dot" /><span><strong>{card.title}</strong><small>{card.rule || '本机'} · {formatRelative(card.createdAt, data.now)}</small></span><Badge tone={card.kind === 'ask' ? 'amber' : 'blue'}>{card.kind === 'ask' ? '待决定' : '通知'}</Badge></button>)}</div> : <EmptyState title="收件箱已清空" description="Agent 需要决定或确认时会出现在这里。" />}

                  </Panel>

                  <Panel title="Agent 状态" description={`${data.agents.filter((agent) => agent.online).length} / ${data.agents.length} 在线`} action={<Button variant="ghost" size="sm" onClick={() => navigate('/agents')}>资源<ArrowRight size={12} /></Button>} bodyClassName="flush">

                    <AgentRows agents={data.agents.slice(0, 6)} now={data.now} />

                  </Panel>

                  <Panel title="需要关注" description="失败、额度与通道异常" bodyClassName="flush">

                    {failures.length || limited.length || data.channels.some((channel) => channel.lastFailure) ? <div className="issue-list">

                      {failures.map((run) => <button key={run.id} className="issue-row" onClick={() => navigate(`/runs?selected=${run.id}`)}><TriangleAlert size={14} /><span><strong>运行 #{run.id} {run.state === 'failed' ? '失败' : '状态未知'}</strong><small>{run.error || run.rule}</small></span></button>)}

                      {limited.map((agent) => <div key={agent.id} className="issue-row"><Clock3 size={14} /><span><strong>{agent.name} 额度受限</strong><small>{agent.limited?.reason || '等待额度恢复'}</small></span></div>)}

                      {data.channels.filter((channel) => channel.lastFailure).map((channel) => <div key={channel.id} className="issue-row"><TriangleAlert size={14} /><span><strong>{channel.name} 投递失败</strong><small>{channel.lastFailure?.error}</small></span></div>)}

                    </div> : <EmptyState title="没有需要关注的异常" description="失败运行、额度限制和通道投递问题会显示在这里。" />}

                  </Panel>

                  <Panel title="用量概览" description="仅统计已结束并上报的轮次">

                    <div className="usage-summary">

                      <div><span>总 Token</span><strong>{formatTokens(spending.tokens)}</strong></div>

                      <div><span>缓存读取</span><strong>{formatTokens(spending.cached)}</strong></div>

                      <div><span>已上报费用</span><strong>{formatCost(spending.cost)}</strong></div>

                      <div><span>未上报费用</span><strong>{formatNumber(spending.missingCost)} 轮</strong></div>

                    </div>

                    <div className="usage-foot"><CircleDollarSign size={13} />缺失值不会按零计算，供应商余额未接入。</div>

                  </Panel>

                </div>

              </div>

            </>

          );

        }}

      </QueryState>

    </>

  );

}
