import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, BellRing, CheckCircle2, CircleHelp, KeyRound, PlugZap, Play, Plug, Power, RefreshCw, ServerCog, ShieldCheck, Square, Stethoscope, Terminal, Wrench } from 'lucide-react';
import { useHubState, useInfo } from '../hooks/queries';
import { endpoints, readRulesDocument } from '../services/api/endpoints';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Field, Input, Textarea } from '../components/ui/Field';
import { Dialog } from '../components/ui/Dialog';
import { EmptyState, InlineNotice } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { JobDialog } from '../features/tools/JobDialog';
import { useUiStore } from '../stores/ui.store';
import { formatDate } from '../utils/format';
import { desktop } from '../services/desktop/bridge';

type Kind = 'channels' | 'plugins' | 'services' | 'diagnostics';

export function ResourcePlaceholderPage({ kind }: { kind: Kind }) {
  if (kind === 'channels') return <ChannelsPage />;
  if (kind === 'plugins') return <PluginsPage />;
  if (kind === 'services') return <ServicesPage />;
  return <DiagnosticsPage />;
}

function ChannelsPage() {
  const state = useHubState();
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument });
  return <><PageHeader eyebrow="Channels" title="通知通道" description="查看通道在线状态与最近一次投递结果。" /><QueryState query={state}>{(data) => <Panel title="已配置通道" bodyClassName="flush">{data.channels.length ? <div className="channel-list">{data.channels.map((channel) => <div key={channel.id} className="channel-row"><span className="channel-icon"><BellRing size={16} /></span><div><strong>{channel.name}</strong><small>{channel.id} · 最近活动 {formatDate(channel.seenAt, true)}</small>{channel.lastFailure ? <p className="field-error">卡片 #{channel.lastFailure.card} 投递失败：{channel.lastFailure.error}</p> : null}</div><Badge tone={channel.online ? 'green' : 'neutral'} dot>{channel.online ? '在线' : '离线'}</Badge></div>)}</div> : <EmptyState title="尚未配置通知通道" />}</Panel>}</QueryState>{rules.data ? <InlineNotice tone="info" title="通道配置">通道参数保存在 rules.json，可在设置 → 中台连接 → 高级规则中编辑。</InlineNotice> : null}</>;
}

function PluginsPage() {
  const info = useInfo();
  const jobs = useQuery({ queryKey: ['hub', 'jobs'], queryFn: endpoints.jobs, refetchInterval: 3000 });
  const [url, setUrl] = useState('');
  const [job, setJob] = useState<string | null>(null);
  const [mcpOpen, setMcpOpen] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const toast = useUiStore((store) => store.toast);
  const run = async (args: string[]) => { try { const started = await endpoints.startJob(args); setJob(started.id); } catch (error) { toast({ title: '操作失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); } };
  const mcp: Array<[string, string | undefined]> = [['启动程序', info.data?.node], ['第一个参数', info.data?.cli], ['第二个参数', 'mcp'], ['AGENT_AUTOLOOP_HOME', info.data?.home], ['AGENT_AUTOLOOP_RULES', info.data?.rulesFile]];
  return <><PageHeader eyebrow="Plugins & tools" title="插件与工具" description="安装插件、管理密钥并查看 MCP 接入信息。" /><div className="two-column-grid"><Panel title="安装插件" description="执行项目原有的 Git 克隆与插件校验流程。"><div className="lookup-row"><Input value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/plugin.git" /><Button variant="primary" onClick={() => { if (url.trim()) void run(['add', url.trim()]); }}><PlugZap size={13} />安装</Button></div></Panel><Panel title="密钥管理" description="新密钥只在创建操作输出中出现。"><div className="maintenance-actions"><Button onClick={() => void run(['key', 'list'])}><KeyRound size={13} />查看密钥</Button><Button onClick={() => setKeyOpen(true)}>新建 / 撤销</Button></div></Panel></div><Panel title="MCP 接入" description="由 MCP 客户端启动标准输入输出进程。" action={<Button size="sm" onClick={() => setMcpOpen(true)}>查看接入信息</Button>}><p className="muted">不要将接单 Agent 的用户级 MCP 配置用于管理此中台。</p></Panel><Panel title="操作记录" description="当前工作台进程启动后的命令" bodyClassName="flush">{jobs.data?.length ? <div className="job-list">{jobs.data.map((item) => <button key={item.id} className="job-row" onClick={() => setJob(item.id)}><Terminal size={14} /><span><strong>{item.command}</strong><small>{formatDate(item.startedAt, true)}</small></span><Badge tone={item.done ? item.code === 0 ? 'green' : 'red' : 'amber'}>{item.done ? `退出码 ${item.code ?? '无'}` : '运行中'}</Badge></button>)}</div> : <EmptyState title="还没有操作记录" />}</Panel><JobDialog id={job} onClose={() => setJob(null)} /><Dialog open={mcpOpen} onClose={() => setMcpOpen(false)} title="MCP 接入" size="lg">{mcp.map(([label, value]) => <Field key={label} label={label}><Input readOnly value={value ?? ''} className="mono" /></Field>)}</Dialog><KeyDialog open={keyOpen} onClose={() => setKeyOpen(false)} onRun={run} /></>;
}

function ServicesPage() {
  const runtime = useQuery({ queryKey: ['hub', 'runtime'], queryFn: endpoints.runtime, refetchInterval: 2000 });
  const [setup, setSetup] = useState<'init' | 'join' | null>(null);
  const [job, setJob] = useState<string | null>(null);
  const toast = useUiStore((store) => store.toast);
  const run = async (args: string[]) => { try { const started = await endpoints.startJob(args); setJob(started.id); } catch (error) { toast({ title: '操作失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); } };
  const runtimeAction = async (action: 'start' | 'stop') => { if (!window.confirm(action === 'start' ? '临时启动中台和已配置的 Worker、通道？' : '停止由工作台启动的中台和 Worker？')) return; try { await endpoints.setRuntime(action); toast({ title: action === 'start' ? '已请求启动' : '已请求停止', tone: 'success' }); } catch (error) { toast({ title: '操作失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); } };
  return <><PageHeader eyebrow="Services" title="服务管理" description="管理工作台临时启动的中台进程与系统登录服务。" /><div className="two-column-grid"><Panel title="临时运行" description="只管理由此工作台启动的进程。"><div className="runtime-status"><span className={`status-dot ${runtime.data?.state === 'running' ? 'online' : 'offline'}`} /><div><strong>{runtime.data?.state === 'running' ? '进程运行中' : '进程未运行'}</strong><small>{runtime.data?.pid ? `PID ${runtime.data.pid}` : '没有由工作台启动的进程'}</small></div></div><div className="maintenance-actions"><Button variant="primary" disabled={runtime.data?.state === 'running'} onClick={() => void runtimeAction('start')}><Power size={13} />启动</Button><Button variant="danger" disabled={runtime.data?.state !== 'running'} onClick={() => void runtimeAction('stop')}><Square size={13} />停止</Button></div>{runtime.data?.output ? <pre className="output-block">{runtime.data.output}</pre> : null}</Panel><Panel title="登录服务" description="安装或移除系统服务会启动、重启或停止中台。"><div className="maintenance-actions"><Button onClick={() => { if (window.confirm('安装登录服务并启动或重启中台？')) void run(['service', 'install']); }}><ServerCog size={13} />安装与启动</Button><Button variant="danger" onClick={() => { if (window.confirm('停止并移除登录服务？')) void run(['service', 'remove']); }}>停止并移除</Button></div></Panel></div><Panel title="初始化与加入" description="调用项目原有 CLI，不覆盖已有配置。"><div className="maintenance-actions"><Button onClick={() => setSetup('init')}><Wrench size={13} />初始化本机</Button><Button onClick={() => setSetup('join')}><Plug size={13} />加入中台</Button></div></Panel><JobDialog id={job} onClose={() => setJob(null)} /><SetupDialog kind={setup} onClose={() => setSetup(null)} onRun={run} /></>;
}

function DiagnosticsPage() {
  const info = useInfo();
  const [job, setJob] = useState<string | null>(null);
  const [probeOpen, setProbeOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [checkOpen, setCheckOpen] = useState(false);
  const [checkPath, setCheckPath] = useState('');
  const toast = useUiStore((store) => store.toast);
  const run = async (args: string[], input = '') => { try { const started = await endpoints.startJob(args, input); setJob(started.id); } catch (error) { toast({ title: '操作失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); } };
  const commands = [{ label: '运行诊断', args: ['doctor'], icon: Stethoscope }, { label: '检查规则', args: ['check'], icon: CheckCircle2 }, { label: '规则说明', args: ['rules', 'explain'], icon: CircleHelp }, { label: '查看状态', args: ['status'], icon: Activity }, { label: '查看版本', args: ['--version'], icon: Terminal }, { label: '查看帮助', args: ['help'], icon: CircleHelp }];
  return <><PageHeader eyebrow="Diagnostics" title="诊断与维护" description="运行项目自身诊断、协议检查与提问工具。" /><Panel title="快速检查" description="所有命令通过现有安全 CLI 白名单执行。"><div className="command-grid">{commands.map((command) => { const Icon = command.icon; return <Button key={command.label} onClick={() => void run(command.args)}><Icon size={14} />{command.label}</Button>; })}<Button onClick={() => setCheckOpen(true)}><Wrench size={14} />检查其他规则</Button></div></Panel><div className="two-column-grid"><Panel title="协议检查" description="只适用于专门准备的测试中台。"><Button onClick={() => setProbeOpen(true)}><ShieldCheck size={13} />检查测试中台</Button></Panel><Panel title="发起提问" description="向已配置的外部定时任务发送结构化问题。"><Button onClick={() => setAskOpen(true)}><CircleHelp size={13} />发起提问</Button></Panel></div><Panel title="连接信息"><dl className="settings-facts"><div><dt>数据目录</dt><dd className="mono">{info.data?.home || '—'}</dd></div><div><dt>程序目录</dt><dd className="mono">{info.data?.app || '—'}</dd></div><div><dt>Node</dt><dd className="mono">{info.data?.node || '—'}</dd></div><div><dt>CLI</dt><dd className="mono">{info.data?.cli || '—'}</dd></div></dl></Panel><JobDialog id={job} onClose={() => setJob(null)} /><ProbeDialog open={probeOpen} onClose={() => setProbeOpen(false)} onJob={setJob} /><AskDialog open={askOpen} onClose={() => setAskOpen(false)} onRun={run} /><Dialog open={checkOpen} onClose={() => setCheckOpen(false)} title="检查其他规则" size="sm" footer={<><Button onClick={() => setCheckOpen(false)}>取消</Button><Button variant="primary" onClick={async () => { if (!checkPath.trim()) return; await run(['check', checkPath.trim()]); setCheckOpen(false); }}>检查</Button></>}><Field label="规则文件" required><div className="copy-row"><Input value={checkPath} onChange={(event) => setCheckPath(event.target.value)} /><Button onClick={async () => { const file = await desktop.chooseFile(); if (file) setCheckPath(file); }}>选择文件</Button></div></Field></Dialog></>;
}

function KeyDialog({ open, onClose, onRun }: { open: boolean; onClose: () => void; onRun: (args: string[]) => void }) {
  const [kind, setKind] = useState('source');
  const [name, setName] = useState('');
  const [action, setAction] = useState<'new' | 'remove'>('new');
  return <Dialog open={open} onClose={onClose} title="管理密钥" size="sm" footer={<><Button onClick={onClose}>取消</Button><Button variant={action === 'remove' ? 'danger' : 'primary'} onClick={() => { if (name.trim()) { onRun(['key', action, kind, name.trim()]); onClose(); } }}>执行</Button></>}><Field label="操作"><select className="input select" value={action} onChange={(event) => setAction(event.target.value as 'new' | 'remove')}><option value="new">新建</option><option value="remove">撤销</option></select></Field><Field label="密钥类型"><select className="input select" value={kind} onChange={(event) => setKind(event.target.value)}><option value="source">事件来源</option><option value="worker">接单程序</option><option value="channel">通知通道</option><option value="owner">本人</option></select></Field><Field label="名称" required><Input value={name} onChange={(event) => setName(event.target.value)} /></Field></Dialog>;
}

function SetupDialog({ kind, onClose, onRun }: { kind: 'init' | 'join' | null; onClose: () => void; onRun: (args: string[]) => void }) {
  const [url, setUrl] = useState('');
  const [worker, setWorker] = useState('worker-1');
  const [key, setKey] = useState('');
  const [agent, setAgent] = useState('');
  const [command, setCommand] = useState('');
  const [port, setPort] = useState('3350');
  const [service, setService] = useState(true);
  const run = () => {
    const args = kind === 'init' ? ['init', '--port', port || '3350'] : ['join', url, '--worker', worker, '--key', key];
    if (kind === 'init') { if (agent === 'command') args.push('--command', command); else if (agent) args.push('--agent', agent); }
    if (!service) args.push('--no-service');
    onRun(args); onClose();
  };
  return <Dialog open={Boolean(kind)} onClose={onClose} title={kind === 'init' ? '初始化本机' : '加入中台'} size="sm" footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={run}>执行</Button></>}>{kind === 'init' ? <><Field label="Agent"><select className="input select" value={agent} onChange={(event) => setAgent(event.target.value)}><option value="">自动发现</option><option value="codex">Codex</option><option value="claude">Claude Code</option><option value="command">自定义命令</option></select></Field>{agent === 'command' ? <Field label="自定义命令"><Input value={command} onChange={(event) => setCommand(event.target.value)} placeholder="node {'{prompt}'}" /></Field> : null}<Field label="中台端口"><Input type="number" value={port} onChange={(event) => setPort(event.target.value)} /></Field></> : <><Field label="中台地址"><Input value={url} onChange={(event) => setUrl(event.target.value)} /></Field><Field label="Worker 名称"><Input value={worker} onChange={(event) => setWorker(event.target.value)} /></Field><Field label="Worker 密钥"><Input type="password" value={key} onChange={(event) => setKey(event.target.value)} /></Field></>}<label className="checkbox-line"><input type="checkbox" checked={service} onChange={(event) => setService(event.target.checked)} />同时安装登录服务</label></Dialog>;
}

function ProbeDialog({ open, onClose, onJob }: { open: boolean; onClose: () => void; onJob: (id: string) => void }) {
  const [url, setUrl] = useState('');
  const [keys, setKeys] = useState({ source: '', worker: '', channel: '', owner: '' });
  const [eventType, setEventType] = useState('feedback.new');
  const [answerer, setAnswerer] = useState('me');
  const submit = async () => { try { const started = await endpoints.probe({ url, keys, eventType, answerer }); onJob(started.id); onClose(); } catch { /* Validation is handled by the server. */ } };
  return <Dialog open={open} onClose={onClose} title="检查测试中台" description="检查会在目标系统写入事件和卡片，只适用于专用测试环境。" size="lg" footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={() => void submit()}>开始检查</Button></>}><Field label="测试中台地址"><Input value={url} onChange={(event) => setUrl(event.target.value)} /></Field><div className="form-grid">{(['source', 'worker', 'channel', 'owner'] as const).map((name) => <Field key={name} label={`${name} 密钥`}><Input type="password" value={keys[name]} onChange={(event) => setKeys((current) => ({ ...current, [name]: event.target.value }))} /></Field>)}</div><Field label="测试事件类型"><Input value={eventType} onChange={(event) => setEventType(event.target.value)} /></Field><Field label="测试回答人"><Input value={answerer} onChange={(event) => setAnswerer(event.target.value)} /></Field></Dialog>;
}

function AskDialog({ open, onClose, onRun }: { open: boolean; onClose: () => void; onRun: (args: string[], input?: string) => void }) {
  const rules = useQuery({ queryKey: ['hub', 'rules'], queryFn: readRulesDocument, enabled: open });
  const [task, setTask] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [options, setOptions] = useState('');
  const [key, setKey] = useState('');
  const tasks = (rules.data?.data.elsewhere ?? []).filter((item) => item.cwd && (item.skill || item.prompt || rules.data?.data.agents[item.to]?.use === 'command'));
  const submit = () => { const list = options.split(/\r?\n/).map((item) => item.trim()).filter(Boolean); if (!task || !title.trim() || !text.trim() || list.length < 2 || list.length > 5) return; onRun(['ask', '--task', task], JSON.stringify({ title, text, options: list, ...(key ? { key } : {}) })); onClose(); };
  return <Dialog open={open} onClose={onClose} title="发起提问" size="lg" footer={<><Button onClick={onClose}>取消</Button><Button variant="primary" onClick={submit}>发送提问</Button></>}><Field label="外部定时任务"><select className="input select" value={task} onChange={(event) => setTask(event.target.value)}><option value="">选择任务</option>{tasks.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</select></Field><Field label="问题标题"><Input value={title} onChange={(event) => setTitle(event.target.value)} /></Field><Field label="问题说明"><Textarea value={text} onChange={(event) => setText(event.target.value)} /></Field><Field label="备选答案" hint="每行一个，2 到 5 个"><Textarea value={options} onChange={(event) => setOptions(event.target.value)} /></Field><Field label="问题编号（可选）"><Input value={key} onChange={(event) => setKey(event.target.value)} /></Field></Dialog>;
}
