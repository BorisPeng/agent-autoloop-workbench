import { useMemo, useState } from 'react';
import { CheckCheck, Inbox, Search } from 'lucide-react';
import { useHubState } from '../hooks/queries';
import { useUiStore } from '../stores/ui.store';
import { PageHeader, Panel, SegmentedControl } from '../components/ui/Layout';
import { Input } from '../components/ui/Field';
import { CardStatusBadge } from '../components/ui/StatusBadge';
import { Badge } from '../components/ui/Badge';
import { EmptyState } from '../components/ui/Feedback';
import { QueryState } from '../components/data-display/QueryState';
import { formatRelative } from '../utils/format';
import { usePersistentState } from '../hooks/usePersistentState';

export function InboxPage() {
  const state = useHubState();
  const openDetail = useUiStore((store) => store.openDetail);
  const [tab, setTab] = usePersistentState<'open' | 'recent'>('workbench.inbox.tab', 'open');
  const [query, setQuery] = usePersistentState('workbench.inbox.query', '');

  const cards = useMemo(() => {
    const source = tab === 'open' ? state.data?.cards ?? [] : state.data?.recentCards ?? [];
    const keyword = query.trim().toLowerCase();
    return source.filter((card) => !keyword || `${card.title} ${card.text} ${card.rule ?? ''} #${card.id}`.toLowerCase().includes(keyword));
  }, [state.data, tab, query]);

  return (
    <>
      <PageHeader eyebrow="Inbox" title="待处理事项" description="在一个工作流中回答、确认并结案 Agent 卡片。" actions={<SegmentedControl value={tab} onChange={setTab} options={[{ value: 'open', label: `待处理 ${state.data?.cards.length ?? 0}` }, { value: 'recent', label: '已处理' }]} />} />
      <QueryState query={state}>
        {(data) => (
          <Panel bodyClassName="flush">
            <div className="list-toolbar">
              <div className="search-field"><Search size={14} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索标题、内容、规则或编号" aria-label="搜索待处理事项" /></div>
              <span className="muted">{cards.length} 项</span>
            </div>
            {cards.length ? <div className="inbox-list">{cards.map((card) => (
              <button key={card.id} className="inbox-row" onClick={() => openDetail({ type: 'card', id: card.id, payload: card })}>
                <span className={card.kind === 'ask' ? 'inbox-icon ask' : 'inbox-icon notice'}>{card.kind === 'ask' ? <Inbox size={15} /> : <CheckCheck size={15} />}</span>
                <span className="inbox-copy"><span className="inbox-title"><strong>{card.title}</strong><span className="mono">#{card.id}</span>{card.tags.slice(0, 2).map((tag) => <Badge key={tag}>{tag}</Badge>)}</span><span className="inbox-preview">{card.text || '没有补充说明'}</span><span className="inbox-meta">{card.rule || '本机'}<i />{formatRelative(card.createdAt, data.now)}</span></span>
                <span className="inbox-status"><CardStatusBadge state={card.state} />{card.kind === 'ask' && card.options.length ? <small>{card.options.length} 个选项</small> : null}</span>
              </button>
            ))}</div> : <EmptyState title={query ? '没有匹配的事项' : tab === 'open' ? '收件箱已清空' : '还没有已处理记录'} description={query ? '尝试更换关键词或清除搜索。' : 'Agent 发来的提问和通知会显示在这里。'} />}
          </Panel>
        )}
      </QueryState>
    </>
  );
}
