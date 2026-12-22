import { useEffect, useState } from 'react';
import { Eye, EyeOff, Save } from 'lucide-react';
import { ApiError } from '../../services/api/client';
import { Button } from '../../components/ui/Button';
import { InlineNotice } from '../../components/ui/Feedback';
import { useUiStore } from '../../stores/ui.store';

export interface FileEditorProps {
  title: string;
  description: string;
  load: () => Promise<{ text: string; hash: string }>;
  save: (text: string, hash: string) => Promise<unknown>;
  sensitive?: boolean;
}

function redact(value: unknown, key = ''): unknown {
  if (Array.isArray(value)) return value.map((item) => redact(item, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redact(item, name)]));
  if (typeof value === 'string' && /key|secret|token|password|authorization|credential|owner/i.test(key)) return value ? '••••••••（已隐藏）' : '';
  return value;
}

export function FileEditor({ title, description, load, save, sensitive = false }: FileEditorProps) {
  const [text, setText] = useState('');
  const [hash, setHash] = useState('');
  const [revealed, setRevealed] = useState(!sensitive);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const toast = useUiStore((store) => store.toast);

  const read = async () => {
    setLoading(true);
    setError('');
    try {
      const file = await load();
      setHash(file.hash);
      if (sensitive) {
        try { setText(JSON.stringify(redact(JSON.parse(file.text)), null, 2)); } catch { setText('配置内容无法预览，请显示完整配置后检查。'); }
      } else setText(file.text);
    } catch (cause) { setError(cause instanceof Error ? cause.message : '读取失败'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void read(); }, []);

  const reveal = () => {
    if (!window.confirm('完整配置包含敏感凭据。只应在可信屏幕上显示，且不要截图或分享。继续？')) return;
    void (async () => { const file = await load(); setText(file.text); setHash(file.hash); setRevealed(true); })();
  };
  const hide = () => { setRevealed(false); void read(); };
  const submit = async () => {
    setError('');
    setMessage('');
    try { JSON.parse(text); } catch (cause) { setError(`JSON 格式无效：${cause instanceof Error ? cause.message : ''}`); return; }
    setSaving(true);
    try { await save(text, hash); setMessage('已保存'); toast({ title: `${title}已保存`, tone: 'success' }); const file = await load(); setHash(file.hash); }
    catch (cause) { setError(cause instanceof ApiError && cause.status === 409 ? '配置已被其他程序修改，请重新加载后再试。' : cause instanceof Error ? cause.message : '保存失败'); }
    finally { setSaving(false); }
  };
  return <div className="file-editor">
    <div className="file-editor-head"><div><h3>{title}</h3><p>{description}</p></div><div className="row-actions">{sensitive && !revealed ? <Button size="sm" onClick={reveal}><Eye size={13} />显示完整配置</Button> : sensitive && revealed ? <Button size="sm" variant="ghost" onClick={hide}><EyeOff size={13} />隐藏凭据</Button> : null}<Button size="sm" variant="ghost" onClick={() => void read()}>重新加载</Button><Button size="sm" variant="primary" loading={saving} disabled={sensitive && !revealed} onClick={() => void submit()}><Save size={13} />保存</Button></div></div>
    {error ? <InlineNotice tone="danger" title="无法保存">{error}</InlineNotice> : message ? <InlineNotice tone="success" title={message} /> : null}
    <textarea className="input textarea code-editor mono" value={loading ? '正在读取…' : text} onChange={(event) => setText(event.target.value)} readOnly={loading || (sensitive && !revealed)} spellCheck={false} rows={22} aria-label={title} />
  </div>;
}
