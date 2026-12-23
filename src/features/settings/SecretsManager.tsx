import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Eye, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react';
import { endpoints } from '../../services/api/endpoints';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Field, Input, Textarea } from '../../components/ui/Field';
import { EmptyState } from '../../components/ui/Feedback';
import { useUiStore } from '../../stores/ui.store';

export function SecretsManager() {
  const query = useQuery({ queryKey: ['hub', 'secrets'], queryFn: endpoints.secrets });
  const client = useQueryClient();
  const toast = useUiStore((store) => store.toast);
  const [view, setView] = useState<{ name: string; value: string } | null>(null);
  const [edit, setEdit] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const refresh = () => client.invalidateQueries({ queryKey: ['hub', 'secrets'] });
  const reveal = async (name: string) => { try { setView(await endpoints.secretValue(name)); } catch (error) { toast({ title: '读取失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); } };
  const save = async () => {
    if (!query.data) return;
    setSaving(true);
    try { await endpoints.changeSecret('set', edit || newName, value, query.data.hash); await refresh(); setEdit(null); setValue(''); setNewName(''); toast({ title: '已保存，请重启中台', tone: 'success' }); }
    catch (error) { toast({ title: '保存失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
    finally { setSaving(false); }
  };
  const remove = async (name: string) => {
    if (!query.data || !window.confirm(`确定删除「${name}」？`)) return;
    try { await endpoints.changeSecret('remove', name, '', query.data.hash); await refresh(); toast({ title: '已删除，请重启中台', tone: 'success' }); }
    catch (error) { toast({ title: '删除失败', description: error instanceof Error ? error.message : undefined, tone: 'danger' }); }
  };
  return <div className="secrets-manager">
    <div className="settings-section-head"><div><h2>环境变量与密钥</h2><p>默认只显示名称；查看、复制、替换和删除都需要明确操作。</p></div><Button variant="primary" onClick={() => { setEdit(''); setNewName(''); setValue(''); }}><Plus size={14} />添加</Button></div>
    {query.isPending ? <p className="muted">正在读取…</p> : query.data?.names.length ? <div className="secret-list">{query.data.names.map((name) => <div key={name} className="secret-row"><span className="secret-icon"><KeyRound size={15} /></span><span className="mono">{name}</span><div className="row-actions"><Button size="sm" variant="ghost" onClick={() => void reveal(name)}><Eye size={12} />查看</Button><Button size="sm" variant="ghost" onClick={() => { setEdit(name); setValue(''); }}><Pencil size={12} />替换</Button><Button size="sm" variant="danger" onClick={() => void remove(name)}><Trash2 size={12} />删除</Button></div></div>)}</div> : <EmptyState title="还没有环境变量" description="密钥保存在本机 secrets.env，不会进入前端日志。" />}
    <Dialog open={Boolean(view)} onClose={() => setView(null)} title="查看环境变量" description={view?.name} size="sm" footer={<><Button onClick={() => setView(null)}>关闭</Button><Button onClick={async () => { if (view) await navigator.clipboard.writeText(view.value); toast({ title: '已复制', tone: 'success' }); }}><Copy size={13} />复制</Button></>}><Textarea id="secret-value" readOnly value={view?.value ?? ''} rows={6} /></Dialog>
    <Dialog open={edit !== null} onClose={() => setEdit(null)} title={edit ? '替换环境变量' : '添加环境变量'} size="sm" footer={<><Button onClick={() => setEdit(null)}>取消</Button><Button variant="primary" loading={saving} onClick={() => void save()}>保存</Button></>}>{edit ? <p className="mono detail-prose">{edit}</p> : <Field label="名称" required><Input name="name" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="AGENT_AUTOLOOP_SECRET_GITHUB" /></Field>}<Field label={edit ? '新值' : '值'} required><Input name="value" type="password" value={value} onChange={(event) => setValue(event.target.value)} autoComplete="new-password" /></Field></Dialog>
  </div>;
}
