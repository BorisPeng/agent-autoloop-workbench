import { ArrowUpRight, Clock3, LoaderCircle, Square } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Agent, Run } from '../../types/models';
import { RunStatusBadge } from '../ui/StatusBadge';
import { Badge } from '../ui/Badge';
import { EmptyState } from '../ui/Feedback';
import { formatDate, formatRelative, formatTokens } from '../../utils/format';
import { useUiStore } from '../../stores/ui.store';
import { cn } from '../../utils/cn';

export function RunRows({ runs, agents = [], compact = false, now, emptyTitle = '还没有运行记录', emptyDescription = '任务运行后，这里会显示真实状态、结果和用量。' }: { runs: Run[]; agents?: Agent[]; compact?: boolean; now?: string; emptyTitle?: string; emptyDescription?: string }) {
  const openDetail = useUiStore((state) => state.openDetail);
  const navigate = useNavigate();
  if (!runs.length) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return (
    <div className={compact ? 'run-list compact' : 'run-list'}>
      {runs.map((run) => {
        const agent = agents.find((item) => item.id === run.agent);
        const waitingQuota = run.state === 'queued' && Boolean(agent?.limited);
        return (
          <button key={run.id} className="run-row" onClick={() => { openDetail({ type: 'run', id: run.id, payload: run }); if (!compact) navigate(`/runs?selected=${run.id}`); }}>
            <span className={cn('run-state-icon', run.state)}>
              {run.state === 'claimed' ? <LoaderCircle className="spin" size={14} /> : run.state === 'queued' ? <Clock3 size={14} /> : run.state === 'failed' ? <Square size={12} /> : <ArrowUpRight size={14} />}
            </span>
            <span className="run-row-main">
              <span className="run-row-title"><strong>{run.rule}</strong><span className="mono">#{run.id}</span>{run.tags.slice(0, 2).map((tag) => <Badge key={tag}>{tag}</Badge>)}</span>
              <span className="run-row-sub">{run.summary || run.error || `${run.agent} · ${formatRelative(run.createdAt, now)}`}</span>
              {!compact ? <span className="run-row-meta">{run.agent}<i />{formatDate(run.createdAt)}{run.usage?.input !== undefined || run.usage?.output !== undefined ? <><i />{formatTokens((run.usage.input ?? 0) + (run.usage.output ?? 0))} Token</> : null}</span> : null}
            </span>
            <RunStatusBadge state={run.state} waitingQuota={waitingQuota} />
          </button>
        );
      })}
    </div>
  );
}
