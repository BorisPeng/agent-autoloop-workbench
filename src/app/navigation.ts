import {
  BellRing,
  Bot,
  Boxes,
  CalendarClock,
  ChartNoAxesCombined,
  History,
  Inbox,
  LayoutDashboard,
  ListTodo,
  PlugZap,
  RefreshCw,
  ServerCog,
  Settings,
  Webhook,
  Wrench,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  badge?: 'attention';
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const navigation: NavGroup[] = [
  {
    label: '工作空间',
    items: [
      { label: '概览', path: '/overview', icon: LayoutDashboard },
      { label: '待处理事项', path: '/inbox', icon: Inbox, badge: 'attention' },
      { label: '任务与规则', path: '/tasks', icon: ListTodo },
      { label: '运行记录', path: '/runs', icon: History },
    ],
  },
  {
    label: '自动化',
    items: [
      { label: '规则与调度', path: '/schedules', icon: CalendarClock },
      { label: 'Codex 会话续跑', path: '/codex', icon: RefreshCw },
      { label: '事件管理', path: '/events', icon: Webhook },
      { label: '复查与补跑', path: '/rechecks', icon: RefreshCw },
    ],
  },
  {
    label: '资源管理',
    items: [
      { label: 'Agent 管理', path: '/agents', icon: Bot },
      { label: '模型与用量', path: '/usage', icon: ChartNoAxesCombined },
      { label: '通知通道', path: '/channels', icon: BellRing },
      { label: '插件与工具', path: '/plugins', icon: PlugZap },
    ],
  },
  {
    label: '系统',
    items: [
      { label: '服务管理', path: '/services', icon: ServerCog },
      { label: '设置', path: '/settings', icon: Settings },
      { label: '诊断与维护', path: '/diagnostics', icon: Wrench },
    ],
  },
];

export const pageTitles: Record<string, string> = Object.fromEntries(
  navigation.flatMap((group) => group.items.map((item) => [item.path, item.label])),
);

pageTitles['/tasks/new'] = '新建任务';
pageTitles['/settings/appearance'] = '外观';
pageTitles['/settings/connection'] = '中台连接';
pageTitles['/settings/environment'] = '环境变量与密钥';
pageTitles['/settings/maintenance'] = '备份与维护';
pageTitles['/settings/about'] = '关于';
pageTitles['/settings/general'] = '设置';
