export function formatDate(value?: string | null, withYear = false) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('zh-CN', {
    year: withYear ? 'numeric' : undefined,
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatRelative(value?: string | null, now?: string) {
  if (!value) return '—';
  const time = Date.parse(value);
  const base = now ? Date.parse(now) : Date.now();
  const diff = base - time;
  const abs = Math.abs(diff);
  if (abs < 60_000) return '刚刚';
  if (abs < 3_600_000) return `${Math.round(diff / 60_000)} 分钟${diff >= 0 ? '前' : '后'}`;
  if (abs < 86_400_000) return `${Math.round(diff / 3_600_000)} 小时${diff >= 0 ? '前' : '后'}`;
  return formatDate(value);
}

export function formatNumber(value?: number | null) {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('zh-CN') : '未上报';
}

export function formatTokens(value?: number | null) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '未上报';
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 1 : 2)}M`;
  if (value >= 1000) return `${Number((value / 1000).toFixed(value >= 100_000 ? 0 : 1))}K`;
  return String(value);
}

export function formatCost(value?: number | null) {
  return typeof value === 'number' && Number.isFinite(value) ? `$${value.toFixed(value < 1 ? 4 : 2)}` : '未上报';
}

export function durationBetween(start?: string | null, end?: string | null) {
  if (!start) return '—';
  const from = Date.parse(start);
  const to = end ? Date.parse(end) : Date.now();
  if (Number.isNaN(from) || Number.isNaN(to)) return '—';
  const seconds = Math.max(0, Math.floor((to - from) / 1000));
  if (seconds < 60) return `${seconds} 秒`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分 ${seconds % 60} 秒`;
  return `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分`;
}

export function compactNumber(value: number) {
  return new Intl.NumberFormat('zh-CN', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}
