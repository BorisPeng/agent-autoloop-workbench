import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArchiveRestore, ArrowUpRight, Check, DatabaseBackup, HardDrive, Info, Monitor, Moon, Palette, RefreshCw, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import { useHealth, useInfo } from '../hooks/queries';
import { endpoints } from '../services/api/endpoints';
import { PageHeader, Panel } from '../components/ui/Layout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Field, Input } from '../components/ui/Field';
import { Dialog } from '../components/ui/Dialog';
import { InlineNotice } from '../components/ui/Feedback';
import { FileEditor } from '../features/settings/FileEditor';
import { SecretsManager } from '../features/settings/SecretsManager';
import { JobDialog } from '../features/tools/JobDialog';
import { useThemeStore } from '../stores/theme.store';
import { useUiStore } from '../stores/ui.store';
import type { Theme } from '../types/models';
import { cn } from '../utils/cn';

const sections = [
  { id: 'general', label: '常规', icon: Info },
  { id: 'appearance', label: '外观', icon: Palette },
  { id: 'connection', label: '中台连接', icon: HardDrive },
  { id: 'environment', label: '环境变量与密钥', icon: ShieldCheck },
  { id: 'maintenance', label: '备份与维护', icon: DatabaseBackup },
  { id: 'about', label: '关于', icon: Monitor },
];

export function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const section = location.pathname.split('/')[2] || 'general';
  const info = useInfo();
  const health = useHealth();
  const theme = useThemeStore((store) => store.theme);
  const setTheme = useThemeStore((store) => store.setTheme);
  const toast = useUiStore((store) => store.toast);
  const [connectionTab, setConnectionTab] = useState<'config' | 'rules'>('config');
  const [maintenance, setMaintenance] = useState<'backup' | 'restore' | 'update' | 'uninstall' | null>(null);
  const [path, setPath] = useState('');
  const [job, setJob] = useState<string | null>(null);

  const runMaintenance = async () => {
    if (!maintenance) return;
    if (maintenance === 'restore' && !path.trim()) { toast({ title: '请选择备份目录', tone: 'warning' }); return; }
    const args = maintenance === 'backup' ? ['backup', ...(path.trim() ? [path.trim()] : [])] : maintenance === 'restore' ? ['restore', path.trim(), '--yes'] : maintenance === 'update' ? ['update'] : ['uninstall', '--yes'];
    try { const started = await endpoints.startJob(args); setJob(started.id); setMaintenance(null); setPath(''); }
    catch (error) { toast({ title: '操作失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };

  return <>
    <PageHeader eyebrow="Settings" title="设置" description="管理外观、本机连接、安全凭据与维护操作。" />
    <div className="settings-layout">
      <nav className="settings-nav" aria-label="设置分类">{sections.map((item) => { const Icon = item.icon; return <button key={item.id} className={section === item.id ? 'active' : ''} onClick={() => navigate(`/settings/${item.id}`)}><Icon size={14} />{item.label}</button>; })}</nav>
      <div className="settings-content">
        {section === 'general' ? <><Panel title="工作台信息"><dl className="settings-facts"><div><dt>数据目录</dt><dd className="mono">{info.data?.home || '—'}</dd></div><div><dt>中台程序目录</dt><dd className="mono">{info.data?.app || '—'}</dd></div><div><dt>规则文件</dt><dd className="mono">{info.data?.rulesFile || '—'}</dd></div><div><dt>本地版本</dt><dd>{info.data?.localVersion || '—'}</dd></div><div><dt>运行中提交</dt><dd className="mono">{health.data?.commit?.slice(0, 12) || '—'}</dd></div><div><dt>连接状态</dt><dd><Badge tone={health.data?.ok ? 'green' : 'red'} dot>{health.data?.ok ? '正常' : '异常'}</Badge></dd></div></dl></Panel><Panel title="安全边界"><div className="security-grid"><div><ShieldCheck size={17} /><strong>仅本机访问</strong><p>服务只监听 127.0.0.1，API 使用每进程 Token。</p></div><div><ShieldCheck size={17} /><strong>Electron 隔离</strong><p>保留 contextIsolation、Sandbox 与窄 Preload 桥接。</p></div><div><ShieldCheck size={17} /><strong>原子保存</strong><p>配置保存前校验并检查哈希冲突。</p></div></div></Panel></> : null}
        {section === 'appearance' ? <Panel title="主题" description="深色与浅色独立适配；系统主题会跟随操作系统变化。"><div className="theme-options">{([{ id: 'dark', label: '深色', icon: Moon }, { id: 'light', label: '浅色', icon: Sun }, { id: 'system', label: '跟随系统', icon: Monitor }] as Array<{ id: Theme; label: string; icon: typeof Moon }>).map((item) => { const Icon = item.icon; return <button key={item.id} className={cn('theme-option', theme === item.id && 'active')} onClick={() => setTheme(item.id)}><div className={`theme-preview ${item.id}`}><span /><span /><span /></div><div><Icon size={14} /><strong>{item.label}</strong>{theme === item.id ? <Check size={14} /> : null}</div></button>; })}</div><InlineNotice tone="info" title="减少动态效果">系统开启“减少动态效果”后，页面过渡与加载动画会自动减弱。</InlineNotice></Panel> : null}
        {section === 'connection' ? <Panel title="连接与规则配置" description="配置包含凭据时默认隐藏；规则编辑器保留所有上游字段。"><div className="settings-tabs"><button className={connectionTab === 'config' ? 'active' : ''} onClick={() => setConnectionTab('config')}>本机连接</button><button className={connectionTab === 'rules' ? 'active' : ''} onClick={() => setConnectionTab('rules')}>高级规则</button></div>{connectionTab === 'config' ? <FileEditor key="config" title="config.json" description="修改后需要重启中台。敏感字段默认隐藏。" load={endpoints.config} save={endpoints.saveConfig} sensitive /> : <FileEditor key="rules" title="rules.json" description="保存前由上游 parseRules 校验；不会改变正在运行的轮次。" load={endpoints.rules} save={endpoints.saveRules} />}</Panel> : null}
        {section === 'environment' ? <Panel><SecretsManager /></Panel> : null}
        {section === 'maintenance' ? <><Panel title="备份与恢复" description="备份包含密钥，请妥善保存；恢复前先停止中台。"><div className="maintenance-actions"><Button onClick={() => { setMaintenance('backup'); setPath(''); }}><DatabaseBackup size={14} />创建备份</Button><Button onClick={() => { setMaintenance('restore'); setPath(''); }}><ArchiveRestore size={14} />恢复备份</Button></div></Panel><Panel title="程序维护" description="更新与卸载会调用项目原有 CLI，并保留确认流程。"><div className="maintenance-actions"><Button onClick={() => setMaintenance('update')}><RefreshCw size={14} />更新程序</Button><Button variant="danger" onClick={() => setMaintenance('uninstall')}><Trash2 size={14} />卸载程序</Button></div></Panel><InlineNotice tone="warning" title="不可逆操作">恢复、更新和卸载可能重启或停止本机服务，请确认当前没有重要任务正在运行。</InlineNotice></> : null}
        {section === 'about' ? <Panel title="关于 Agent Autoloop Workbench"><div className="about-block"><div className="brand-mark large"><Monitor size={22} /></div><div><h3>Agent Autoloop Workbench</h3><p>本机桌面自动化工作台 · V2 前端</p><Badge tone="purple">React + TypeScript</Badge></div></div><p className="detail-prose">本工作台是独立客户端，通过 Agent Autoloop 的 HTTP、CLI 与插件接口工作。上游项目采用 MIT License。</p><Button variant="ghost" onClick={() => navigate('/diagnostics')}>打开诊断与维护<ArrowUpRight size={13} /></Button></Panel> : null}
      </div>
    </div>
    <Dialog open={Boolean(maintenance)} onClose={() => setMaintenance(null)} title={maintenance === 'backup' ? '创建备份' : maintenance === 'restore' ? '恢复备份' : maintenance === 'update' ? '更新程序' : '卸载程序'} size="sm" footer={<><Button onClick={() => setMaintenance(null)}>取消</Button><Button variant={maintenance === 'uninstall' || maintenance === 'restore' ? 'danger' : 'primary'} onClick={() => void runMaintenance()}>确认</Button></>}>
      {maintenance === 'backup' || maintenance === 'restore' ? <Field label={maintenance === 'backup' ? '目标目录（可选）' : '备份目录'} required={maintenance === 'restore'}><Input value={path} onChange={(event) => setPath(event.target.value)} placeholder={maintenance === 'backup' ? '留空使用默认备份目录' : '备份文件所在目录'} /></Field> : <p className="detail-prose">{maintenance === 'update' ? '将按项目配置更新程序并可能重启服务。' : '将停止并移除程序与服务，保留本机数据。'}</p>}
    </Dialog>
    <JobDialog id={job} onClose={() => setJob(null)} />
  </>;
}
