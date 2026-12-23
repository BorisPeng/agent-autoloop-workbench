import { Bell, ChevronRight, CircleHelp, Command, Moon, Plus, RefreshCw, Search, Sun, Monitor } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { pageTitles } from '../../app/navigation';
import { useUiStore } from '../../stores/ui.store';
import { useThemeStore } from '../../stores/theme.store';
import { useRealtimeStore } from '../../stores/realtime.store';
import { useHubState } from '../../hooks/queries';
import { IconButton } from '../ui/IconButton';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';

export function Topbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);
  const streamStatus = useRealtimeStore((state) => state.status);
  const state = useHubState();
  const refetch = state.refetch;
  const title = pageTitles[location.pathname] || '工作台';

  const cycleTheme = () => setTheme(theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark');
  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  return (
    <header className="topbar">
      <div className="breadcrumbs">
        <NavLink to="/overview">工作台</NavLink>
        <ChevronRight size={12} />
        <span>{title}</span>
      </div>
      <div className="topbar-actions">
        <button className="search-trigger" onClick={() => setCommandOpen(true)}>
          <Search size={14} /><span>搜索任务、运行或知识</span><kbd><Command size={10} />K</kbd>
        </button>
        <Badge tone={streamStatus === 'live' ? 'green' : streamStatus === 'offline' ? 'red' : 'neutral'} dot>
          {streamStatus === 'live' ? '已连接' : streamStatus === 'offline' ? '已断开' : '连接中'}
        </Badge>
        <IconButton aria-label="刷新数据" title="刷新数据" onClick={() => void refetch()}><RefreshCw size={15} /></IconButton>
        <IconButton aria-label="切换主题" title="切换主题" onClick={cycleTheme}><ThemeIcon size={15} /></IconButton>
        <IconButton aria-label="待处理事项" title="待处理事项" onClick={() => navigate('/inbox')}><Bell size={15} />{state.data?.totals.attention ? <span className="notification-dot" /> : null}</IconButton>
        <IconButton aria-label="帮助与关于" title="帮助与关于" onClick={() => navigate('/settings/about')}><CircleHelp size={15} /></IconButton>
        <Button variant="primary" size="sm" onClick={() => setCommandOpen(true)}><Plus size={14} />快捷操作</Button>
      </div>
    </header>
  );
}
