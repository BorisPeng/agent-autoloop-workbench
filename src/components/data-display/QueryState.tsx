import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '../ui/Button';
import { EmptyState, Skeleton } from '../ui/Feedback';

export function QueryState<T>({ query, children, emptyTitle, emptyDescription }: { query: ReturnType<typeof useQuery<T>>; children: (data: T) => ReactNode; emptyTitle?: string; emptyDescription?: string }) {
  if (query.isPending) return <Skeleton rows={5} />;
  if (query.isError) {
    return (
      <EmptyState
        icon={<AlertTriangle size={20} />}
        title="无法读取中台数据"
        description={query.error instanceof Error ? query.error.message : '请检查本机中台服务后重试。'}
        action={<Button size="sm" onClick={() => void query.refetch()}><RefreshCw size={13} />重新连接</Button>}
      />
    );
  }
  if (emptyTitle && !query.data) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>{children(query.data)}</>;
}
