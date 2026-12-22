import { useEffect, useState } from 'react';
import { FileClock } from 'lucide-react';
import { endpoints } from '../../services/api/endpoints';
import { EmptyState, Spinner } from '../../components/ui/Feedback';

export function RunWhy({ runId }: { runId: number }) {
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = async () => {
      try {
        const { id } = await endpoints.startJob(['why', String(runId)]);
        const poll = async () => {
          if (stopped) return;
          try {
            const job = await endpoints.job(id);
            if (stopped) return;
            setOutput(job.output ?? '');
            if (job.done) {
              setLoading(false);
              if (job.code !== 0) setError(job.error || job.output || '时间线查询失败');
            } else timer = setTimeout(poll, 700);
          } catch (cause) {
            if (stopped) return;
            setLoading(false);
            setError(cause instanceof Error ? cause.message : '时间线查询失败');
          }
        };
        await poll();
      } catch (cause) {
        if (!stopped) { setLoading(false); setError(cause instanceof Error ? cause.message : '时间线查询失败'); }
      }
    };
    void start();
    return () => { stopped = true; if (timer) clearTimeout(timer); };
  }, [runId]);

  if (loading) return <Spinner label="正在读取上游时间线…" />;
  if (error) return <EmptyState icon={<FileClock size={20} />} title="无法读取时间线" description={error} />;
  if (!output) return <EmptyState icon={<FileClock size={20} />} title="暂无可显示的时间线" description="上游没有返回这一轮的文本记录。" />;
  return <div className="why-timeline">{output.split(/\r?\n/).map((line, index) => <div key={index} className={/^\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(line) ? 'why-event' : 'why-continuation'}>{line || '\u00a0'}</div>)}</div>;
}
