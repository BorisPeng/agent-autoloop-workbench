import type { PointerEvent } from 'react';
import { X } from 'lucide-react';
import { useUiStore } from '../../stores/ui.store';
import { useHubState } from '../../hooks/queries';
import { IconButton } from '../../components/ui/IconButton';
import { EmptyState } from '../../components/ui/Feedback';
import { TaskDetail } from '../tasks/TaskDetail';
import { RunDetail } from '../runs/RunDetail';
import { CardDetail } from '../inbox/CardDetail';
import { AgentDetail } from '../agents/AgentDetail';

export function DetailPanel() {
  const detail = useUiStore((state) => state.detail);
  const close = useUiStore((state) => state.closeDetail);
  const width = useUiStore((state) => state.detailWidth);
  const setWidth = useUiStore((state) => state.setDetailWidth);
  const state = useHubState();
  if (!detail) return null;

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width;
    const move = (next: globalThis.PointerEvent) => setWidth(startWidth - (next.clientX - startX));
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const task = detail.type === 'task' ? detail.payload ?? state.data?.lines.find((item) => item.id === detail.id) : undefined;
  const run = detail.type === 'run' ? detail.payload ?? state.data?.runs.find((item) => item.id === detail.id) : undefined;
  const card = detail.type === 'card' ? detail.payload ?? [...(state.data?.cards ?? []), ...(state.data?.recentCards ?? [])].find((item) => item.id === detail.id) : undefined;
  const agent = detail.type === 'agent' ? detail.payload ?? state.data?.agents.find((item) => item.id === detail.id) : undefined;
  const title = detail.type === 'task' ? '任务详情' : detail.type === 'run' ? `运行 #${detail.id}` : detail.type === 'card' ? '待处理事项' : detail.type === 'agent' ? 'Agent 详情' : '事件详情';

  return (
    <aside className="detail-panel" style={{ width }}>
      <div className="detail-resizer" onPointerDown={startResize} />
      <header className="detail-header"><div><span>详情面板</span><h2>{title}</h2></div><IconButton aria-label="关闭详情" onClick={close}><X size={16} /></IconButton></header>
      <div className="detail-content">
        {detail.type === 'task' ? task ? <TaskDetail line={task} /> : <EmptyState title="任务不在当前快照中" description="请返回任务列表重新打开。" /> : null}
        {detail.type === 'run' ? run ? <RunDetail run={run} /> : <EmptyState title="运行记录不在当前快照中" description="请从运行记录列表重新打开。" /> : null}
        {detail.type === 'card' ? card ? <CardDetail card={card} /> : <EmptyState title="卡片不存在" /> : null}
        {detail.type === 'agent' ? agent ? <AgentDetail agent={agent} /> : <EmptyState title="Agent 不存在" /> : null}
        {detail.type === 'event' ? <EmptyState title={`事件 #${detail.id}`} description="事件详情可从事件管理页查询。" /> : null}
      </div>
    </aside>
  );
}
