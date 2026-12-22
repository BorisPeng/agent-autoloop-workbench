import { Bot, CircleOff } from 'lucide-react';
import type { Agent } from '../../types/models';
import { Badge } from '../ui/Badge';
import { EmptyState } from '../ui/Feedback';
import { formatDate, formatRelative } from '../../utils/format';
import { useUiStore } from '../../stores/ui.store';

export function AgentRows({ agents, now }: { agents: Agent[]; now?: string }) {
  const openDetail = useUiStore((state) => state.openDetail);
  if (!agents.length) return <EmptyState title="尚未配置 Agent" description="Agent 配置保存在 rules.json 中。" />;
  return (
    <div className="agent-list">
      {agents.map((agent) => (
        <button key={agent.id} className="agent-row" onClick={() => openDetail({ type: 'agent', id: agent.id, payload: agent })}>
          <span className={agent.online ? 'agent-avatar online' : 'agent-avatar'}>{agent.online ? <Bot size={15} /> : <CircleOff size={15} />}</span>
          <span className="agent-copy"><strong>{agent.name}</strong><small>{agent.worker} · {formatRelative(agent.seenAt, now)}</small></span>
          {agent.limited ? <Badge tone="amber">额度 {formatDate(agent.limited.until)} 恢复</Badge> : <Badge tone={agent.online ? 'green' : 'neutral'} dot>{agent.online ? '在线' : '离线'}</Badge>}
        </button>
      ))}
    </div>
  );
}
