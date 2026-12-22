import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { RunStatusBadge } from '../components/ui/StatusBadge';

describe('core UI components', () => {
  it('renders semantic status badges', () => {
    render(<><RunStatusBadge state="done" /><RunStatusBadge state="queued" waitingQuota /><Badge tone="purple">标签</Badge></>);
    expect(screen.getByText('已完成')).toBeInTheDocument();
    expect(screen.getByText('等待额度')).toBeInTheDocument();
    expect(screen.getByText('标签')).toBeInTheDocument();
  });

  it('disables a loading button and exposes its content', () => {
    render(<Button loading>保存</Button>);
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
  });
});
