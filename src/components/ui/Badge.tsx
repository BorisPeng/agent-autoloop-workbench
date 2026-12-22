import type { HTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: 'neutral' | 'purple' | 'green' | 'amber' | 'red' | 'blue';
  dot?: boolean;
}

export function Badge({ tone = 'neutral', dot, className, children, ...props }: BadgeProps) {
  return (
    <span className={cn('badge', `badge-${tone}`, className)} {...props}>
      {dot ? <span className="badge-dot" /> : null}
      {children}
    </span>
  );
}
