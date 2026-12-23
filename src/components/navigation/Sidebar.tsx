import { useState, type PointerEvent } from 'react';
import { ChevronDown, ChevronRight, Orbit, PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { navigation } from '../../app/navigation';
import { useUiStore } from '../../stores/ui.store';
import { useRealtimeStore } from '../../stores/realtime.store';
import { useHubState } from '../../hooks/queries';
import { IconButton } from '../ui/IconButton';
import { cn } from '../../utils/cn';

export function Sidebar() {
  const collapsed = useUiStore((state) => state.sidebarCollapsed);
  const width = useUiStore((state) => state.sidebarWidth);
  const setCollapsed = useUiStore((state) => state.setSidebarCollapsed);
  const setWidth = useUiStore((state) => state.setSidebarWidth);
  const streamStatus = useRealtimeStore((state) => state.status);
  const state = useHubState();
  const navigate = useNavigate();
  const [closedGroups, setClosedGroups] = useState<Set<string>>(new Set());

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width;
    const move = (next: globalThis.PointerEvent) => setWidth(startWidth + next.clientX - startX);
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  const toggleGroup = (label: string) => {
    setClosedGroups((current) => {
      const next = new Set(current);
      if (next.has(label)) next.delete(label); else next.add(label);
      return next;
    });
  };

  return (
    <aside className={cn('sidebar', collapsed && 'collapsed')} style={{ width: collapsed ? 64 : width }}>
      <div className="brand">
        <div className="brand-mark"><Orbit size={19} strokeWidth={1.8} /></div>
        {!collapsed ? <div className="brand-copy"><strong>Autoloop</strong><span>WORKBENCH</span></div> : null}
        <IconButton className="collapse-button" aria-label={collapsed ? '展开侧边栏' : '折叠侧边栏'} onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </IconButton>
      </div>

      {!collapsed ? (
        <button className="sidebar-create" onClick={() => navigate('/tasks/new')}>
          <Plus size={15} />新建任务<span>⌘ N</span>
        </button>
      ) : (
        <IconButton className="collapsed-create" aria-label="新建任务" onClick={() => navigate('/tasks/new')}><Plus size={17} /></IconButton>
      )}

      <nav className="sidebar-nav" aria-label="主导航">
        {navigation.map((group) => {
          const closed = closedGroups.has(group.label);
          return (
            <div className="nav-group" key={group.label}>
              {!collapsed ? (
                <button className="nav-group-label" onClick={() => toggleGroup(group.label)}>
                  <span>{group.label}</span>{closed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                </button>
              ) : null}
              {!closed || collapsed ? group.items.map((item) => {
                const Icon = item.icon;
                const count = item.badge === 'attention' ? state.data?.totals.attention ?? 0 : 0;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) => cn('nav-item', isActive && 'active')}
                  >
                    <Icon size={16} strokeWidth={1.8} />
                    {!collapsed ? <><span>{item.label}</span>{count ? <i>{count > 99 ? '99+' : count}</i> : null}</> : null}
                  </NavLink>
                );
              }) : null}
            </div>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <div className="connection-status">
          <span className={cn('status-dot', streamStatus === 'live' ? 'online' : streamStatus === 'offline' ? 'offline' : 'pending')} />
          {!collapsed ? <div><strong>{streamStatus === 'live' ? '中台已连接' : streamStatus === 'offline' ? '连接中断' : '正在连接'}</strong><span>本机工作台 · 127.0.0.1</span></div> : null}
        </div>
        {!collapsed ? <div className="workspace-user"><span className="avatar">B</span><div><strong>本地工作区</strong><span>Agent Autoloop</span></div></div> : null}
      </div>
      {!collapsed ? <div className="sidebar-resizer" onPointerDown={startResize} /> : null}
    </aside>
  );
}
