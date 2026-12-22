import { useState } from 'react';
import { Bot, Plus, Search } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useHubState, useCapabilities } from '../hooks/queries';
import { readRulesDocument } from '../services/api/endpoints';
import { useUiStore } from '../stores/ui.store';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Field';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { AgentEditor, emptyAgent } from '../features/agents/AgentEditor';
import { formatDate, formatRelative } from '../utils/format';

export function AgentsPage() {
  const state = useHubState();
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  const capabilities = useCapabilities();
  const openDetail = useUiStore((store) => store.openDetail);
  const [query, setQuery] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const agents = (state.data?.agents ?? []).filter((agent) => `${agent.name} ${agent.id} ${agent.worker} ${agent.use}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <PageHeader eyebrow="Agents" title="Agent 管理" description="查看真实在线状态、Worker、额度限制与执行配置。" actions={<Button variant="primary" onClick={() => setEditorOpen(true)}><Plus size={14} />添加 Agent</Button>} />
    <QueryState query={state}>{(data) => <><div className="list-toolbar standalone"><div className="search-field"><Search size={14} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索 Agent、Worker 或接入方式" /></div><span className="muted">{agents.length} 个 Agent</span></div><Panel bodyClassName="flush">{agents.length ? <div className="agent-table"><div className="agent-table-head"><span>Agent</span><span>状态</span><span>Worker</span><span>模型</span><span>并发</span><span>最近活动</span></div>{agents.map((agent) => { const config = rules.data?.data.agents[agent.id]; return <button key={agent.id} className="agent-table-row" onClick={() => openDetail({ type: 'agent', id: agent.id, payload: agent })}><span className="agent-name"><span className="agent-avatar">{agent.online ? <Bot size={15} /> : <Bot size={15} />}</span><span><strong>{agent.name}</strong><small className="mono">{agent.id} · {agent.use}</small></span></span><span>{agent.limited ? <Badge tone="amber">额度受限</Badge> : <Badge tone={agent.online ? 'green' : 'neutral'} dot>{agent.online ? '在线' : '离线'}</Badge>}</span><span>{agent.worker}</span><span>{config?.model || '程序默认'}{config?.effort ? ` · ${config.effort}` : ''}</span><span>{config?.maxActive ?? '—'}</span><span>{formatRelative(agent.seenAt, data.now)}{agent.limited ? <small className="quota-time">{formatDate(agent.limited.until)} 恢复</small> : null}</span></button>; })}</div> : <EmptyState title={query ? '没有匹配的 Agent' : '尚未配置 Agent'} description="Agent 配置保存在 rules.json 中。" action={<Button size="sm" variant="primary" onClick={() => setEditorOpen(true)}><Plus size={13} />添加 Agent</Button>} />}</Panel></>}</QueryState>
    {rules.data ? <AgentEditor key={editorOpen ? 'open' : 'closed'} open={editorOpen} onClose={() => setEditorOpen(false)} initial={editorOpen ? emptyAgent : undefined} agents={rules.data.data.agents} capabilities={capabilities.data ?? {}} /> : null}
  </>;
}
