import { useState } from 'react';
import { Bot, Pencil, Stethoscope } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { Agent } from '../../types/models';
import { readRulesDocument } from '../../services/api/endpoints';
import { endpoints } from '../../services/api/endpoints';
import { useCapabilities, useHubState } from '../../hooks/queries';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { RunRows } from '../../components/data-display/RunRows';
import { AgentEditor, parseDeliveryCommand, type AgentEditorValue } from './AgentEditor';
import { formatDate, formatRelative, formatTokens } from '../../utils/format';
import { useUiStore } from '../../stores/ui.store';

export function AgentDetail({ agent }: { agent: Agent }) {
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  const state = useHubState();
  const capabilities = useCapabilities();
  const navigate = useNavigate();
  const toast = useUiStore((store) => store.toast);
  const [editOpen, setEditOpen] = useState(false);
  const [doctorOpen, setDoctorOpen] = useState(false);
  const [doctorOutput, setDoctorOutput] = useState('');
  const config = rules.data?.data.agents[agent.id];
  const delivery = config?.use === 'delivery' ? parseDeliveryCommand(config.command ?? []) : null;
  const runs = state.data?.runs.filter((run) => run.agent === agent.id).slice(0, 5) ?? [];
  const initial: AgentEditorValue | undefined = config ? { id: agent.id, name: config.name, worker: config.worker, use: config.use, model: config.model ?? '', effort: config.effort ?? '', tier: config.tier ?? '', access: config.access ?? 'edit', maxActive: config.maxActive?.toString() ?? '', fallback: config.fallback ?? '', timeout: config.timeout?.toString() ?? '', program: config.program ?? '', command: JSON.stringify(config.command ?? [], null, 2), reviewByAgent: delivery?.reviewByAgent ?? false, riskCommand: delivery?.riskCommand ?? '', repo: delivery?.repo ?? '', reviewPolicy: delivery?.reviewPolicy ?? '', reviewStatus: delivery?.reviewStatus ?? '', toolkit: delivery?.toolkit ?? '', progress: delivery?.progress ?? '', notify: delivery?.notify ?? '', autoMerge: delivery?.autoMerge ?? false } : undefined;
  const doctor = async () => {
    setDoctorOpen(true);
    setDoctorOutput('正在运行诊断…');
    try { const result = await endpoints.cli(['doctor']); setDoctorOutput(result.output || '无输出'); }
    catch (error) { setDoctorOutput(error instanceof Error ? error.message : '诊断失败'); }
  };
  return <div className="agent-detail">
    <div className="detail-title-row"><div><div className="detail-kicker"><Badge tone={agent.online ? 'green' : 'neutral'} dot>{agent.online ? '在线' : '离线'}</Badge><Badge>{agent.use}</Badge></div><h3>{agent.name}</h3></div><span className="agent-avatar large">{agent.online ? <Bot size={20} /> : <Bot size={20} />}</span></div>
    <div className="detail-actions wrap"><Button size="sm" onClick={() => setEditOpen(true)}><Pencil size={12} />编辑配置</Button><Button size="sm" variant="ghost" onClick={() => void doctor()}><Stethoscope size={12} />连接诊断</Button></div>
    <dl className="detail-facts"><div><dt>Agent 编号</dt><dd className="mono">{agent.id}</dd></div><div><dt>Worker</dt><dd>{agent.worker}</dd></div><div><dt>最近活动</dt><dd>{formatRelative(agent.seenAt, state.data?.now)}</dd></div><div><dt>模型</dt><dd>{config?.model || '程序默认'}</dd></div><div><dt>思考强度</dt><dd>{config?.effort || '程序默认'}</dd></div><div><dt>服务档位</dt><dd>{config?.tier || '默认'}</dd></div><div><dt>权限</dt><dd>{config?.access ?? 'edit'}</dd></div><div><dt>并发上限</dt><dd>{config?.maxActive ?? '未单独限制'}</dd></div><div><dt>替补 Agent</dt><dd>{config?.fallback || '不设置'}</dd></div><div><dt>累计 Token</dt><dd>{formatTokens(agent.totals.usage.input + agent.totals.usage.output)}</dd></div></dl>
    {agent.limited ? <div className="error-box">额度受限：{agent.limited.reason}<br />预计 {formatDate(agent.limited.until, true)} 恢复</div> : null}
    <section className="detail-section"><h4>相关运行</h4><RunRows runs={runs} agents={state.data?.agents} compact now={state.data?.now} /></section>
    <Button variant="ghost" size="sm" onClick={() => navigate(`/runs?agent=${encodeURIComponent(agent.id)}`)}>查看全部运行</Button>
    {initial && editOpen ? <AgentEditor open onClose={() => setEditOpen(false)} initial={initial} agents={rules.data?.data.agents ?? {}} capabilities={capabilities.data ?? {}} /> : null}
    <Dialog open={doctorOpen} onClose={() => setDoctorOpen(false)} title="连接诊断" size="lg"><pre className="output-block">{doctorOutput}</pre></Dialog>
  </div>;
}
