import { useEffect, useState } from 'react';
import { endpoints } from '../../services/api/endpoints';
import { Dialog } from '../../components/ui/Dialog';
import { Spinner } from '../../components/ui/Feedback';
import { Button } from '../../components/ui/Button';

export function JobDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [job, setJob] = useState<Awaited<ReturnType<typeof endpoints.job>> | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!id) return;
    setJob(null);
    setError('');
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      try {
        const next = await endpoints.job(id);
        if (stopped) return;
        setJob(next);
        if (!next.done) timer = setTimeout(poll, 800);
      } catch (cause) { if (!stopped) setError(cause instanceof Error ? cause.message : '读取操作失败'); }
    };
    void poll();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [id]);
  return <Dialog open={Boolean(id)} onClose={onClose} title="操作结果" description={job ? `${job.command} · ${job.done ? `退出码 ${job.code ?? '无'}` : '运行中'}` : undefined} size="lg" footer={<Button onClick={onClose}>关闭</Button>}>{error ? <p className="field-error">{error}</p> : !job ? <Spinner label="正在启动…" /> : <><pre className="output-block">{job.output || (job.done ? '（无输出）' : '等待输出…')}</pre>{job.truncated ? <p className="field-hint">输出已截断。</p> : null}</>}</Dialog>;
}
