import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, CornerDownLeft, Plus, RefreshCw, Search, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { navigation } from '../../app/navigation';
import { useUiStore } from '../../stores/ui.store';
import { useHubState } from '../../hooks/queries';
import { Dialog } from '../ui/Dialog';
import { cn } from '../../utils/cn';

interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const open = useUiStore((state) => state.commandOpen);
  const setOpen = useUiStore((state) => state.setCommandOpen);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const state = useHubState();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActive(0);
      setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const pages: CommandItem[] = navigation.flatMap((group) => group.items.map((item) => ({
      id: `page:${item.path}`,
      label: item.label,
      group: group.label,
      icon: <item.icon size={15} />,
      run: () => navigate(item.path),
    })));
    const tasks: CommandItem[] = (state.data?.lines ?? []).map((line) => ({
      id: `task:${line.id}`,
      label: line.name,
      hint: line.agent,
      group: '任务',
      icon: <ArrowRight size={15} />,
      run: () => navigate(`/tasks?selected=${encodeURIComponent(line.id)}`),
    }));
    const runs: CommandItem[] = (state.data?.runs ?? []).slice(0, 20).map((run) => ({
      id: `run:${run.id}`,
      label: `#${run.id} ${run.rule}`,
      hint: run.summary || run.error,
      group: '最近运行',
      icon: <ArrowRight size={15} />,
      run: () => navigate(`/runs?selected=${run.id}`),
    }));
    const actions: CommandItem[] = [
      { id: 'new-task', label: '新建任务', group: '操作', icon: <Plus size={15} />, run: () => navigate('/tasks/new') },
      { id: 'refresh', label: '刷新全部数据', group: '操作', icon: <RefreshCw size={15} />, run: () => void state.refetch() },
      { id: 'settings', label: '打开设置', group: '操作', icon: <Settings size={15} />, run: () => navigate('/settings') },
    ];
    return [...actions, ...pages, ...tasks, ...runs];
  }, [navigate, state.data, state.refetch]);

  const filtered = items.filter((item) => `${item.label} ${item.hint ?? ''} ${item.group}`.toLowerCase().includes(query.toLowerCase())).slice(0, 30);

  const execute = (item?: CommandItem) => {
    if (!item) return;
    setOpen(false);
    item.run();
  };

  return (
    <Dialog open={open} onClose={() => setOpen(false)} title="命令面板" size="md" className="command-dialog">
      <div className="command-search">
        <Search size={17} />
        <input
          ref={input}
          value={query}
          onChange={(event) => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') { event.preventDefault(); setActive((value) => Math.min(filtered.length - 1, value + 1)); }
            if (event.key === 'ArrowUp') { event.preventDefault(); setActive((value) => Math.max(0, value - 1)); }
            if (event.key === 'Enter') { event.preventDefault(); execute(filtered[active]); }
          }}
          placeholder="搜索页面、任务、运行记录或操作…"
          aria-label="搜索命令"
        />
        <kbd>Esc</kbd>
      </div>
      <div className="command-results">
        {filtered.length ? filtered.map((item, index) => (
          <div key={item.id}>
            {index === 0 || filtered[index - 1].group !== item.group ? <div className="command-group-label">{item.group}</div> : null}
            <button
              className={cn('command-item', index === active && 'active')}
              onMouseEnter={() => setActive(index)}
              onClick={() => execute(item)}
            >
              <span className="command-icon">{item.icon}</span>
              <span className="command-copy"><strong>{item.label}</strong>{item.hint ? <small>{item.hint}</small> : null}</span>
              {index === active ? <CornerDownLeft size={13} /> : null}
            </button>
          </div>
        )) : <div className="command-empty">没有匹配的结果</div>}
      </div>
      <footer className="command-footer"><span>↑↓ 选择</span><span>Enter 执行</span><span>Esc 关闭</span></footer>
    </Dialog>
  );
}
