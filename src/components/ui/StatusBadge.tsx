import { Badge } from './Badge';
import type { CardState, RunState } from '../../types/models';

const runLabels: Record<RunState, string> = {
  queued: '排队中',
  claimed: '运行中',
  unknown: '状态未知',
  done: '已完成',
  nothing: '无事可做',
  failed: '失败',
  cancelled: '已停止',
};

const cardLabels: Record<CardState, string> = { open: '待处理', decided: '已回答', closed: '已关闭' };

export function RunStatusBadge({ state, waitingQuota }: { state: RunState; waitingQuota?: boolean }) {
  if (waitingQuota && state === 'queued') return <Badge tone="amber" dot>等待额度</Badge>;
  const tone = state === 'done' || state === 'nothing' ? 'green' : state === 'failed' || state === 'unknown' ? 'red' : state === 'queued' || state === 'claimed' ? 'purple' : 'neutral';
  return <Badge tone={tone} dot>{runLabels[state]}</Badge>;
}

export function CardStatusBadge({ state }: { state: CardState }) {
  const tone = state === 'open' ? 'amber' : state === 'decided' ? 'blue' : 'neutral';
  return <Badge tone={tone} dot>{cardLabels[state]}</Badge>;
}
