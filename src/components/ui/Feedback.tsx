import { AlertTriangle, CheckCircle2, Info, Inbox, LoaderCircle, X, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useUiStore } from '../../stores/ui.store';
import { IconButton } from './IconButton';
import { cn } from '../../utils/cn';

export function EmptyState({ title, description, action, icon }: { title: string; description?: string; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">{icon ?? <Inbox size={20} />}</div>
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function Skeleton({ rows = 3 }: { rows?: number }) {
  return <div className="skeleton-stack">{Array.from({ length: rows }, (_, index) => <span className="skeleton" key={index} />)}</div>;
}

export function Spinner({ label = '加载中' }: { label?: string }) {
  return <span className="spinner-label"><LoaderCircle className="spin" size={15} />{label}</span>;
}

export function InlineNotice({ tone = 'info', title, children, action }: { tone?: 'info' | 'warning' | 'danger' | 'success'; title: string; children?: ReactNode; action?: ReactNode }) {
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'warning' ? AlertTriangle : tone === 'danger' ? XCircle : Info;
  return (
    <div className={cn('inline-notice', `notice-${tone}`)} role="status">
      <Icon size={17} />
      <div><strong>{title}</strong>{children ? <div>{children}</div> : null}</div>
      {action}
    </div>
  );
}

export function ToastViewport() {
  const toasts = useUiStore((state) => state.toasts);
  const dismiss = useUiStore((state) => state.dismissToast);
  return (
    <div className="toast-viewport" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={cn('toast', `toast-${toast.tone}`)}>
          <div><strong>{toast.title}</strong>{toast.description ? <p>{toast.description}</p> : null}</div>
          <IconButton aria-label="关闭提示" onClick={() => dismiss(toast.id)}><X size={14} /></IconButton>
        </div>
      ))}
    </div>
  );
}
