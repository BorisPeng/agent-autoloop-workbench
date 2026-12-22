import type { ReactNode } from 'react';
import { cn } from '../../utils/cn';

export function Metric({ label, value, hint, icon, tone }: { label: string; value: ReactNode; hint?: ReactNode; icon: ReactNode; tone?: 'purple' | 'green' | 'amber' | 'blue' }) {
  return (
    <div className="metric">
      <div className="metric-top"><span>{label}</span><span className={cn('metric-icon', tone && `metric-${tone}`)}>{icon}</span></div>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}
