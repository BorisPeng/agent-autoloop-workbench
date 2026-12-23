import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Sidebar } from '../components/navigation/Sidebar';
import { Topbar } from '../components/navigation/Topbar';
import { CommandPalette } from '../components/navigation/CommandPalette';
import { DetailPanel } from '../features/details/DetailPanel';
import { Skeleton, ToastViewport } from '../components/ui/Feedback';
import { useUiStore } from '../stores/ui.store';

const OverviewPage = lazy(() => import('../pages/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const InboxPage = lazy(() => import('../pages/InboxPage').then((module) => ({ default: module.InboxPage })));
const TasksPage = lazy(() => import('../pages/TasksPage').then((module) => ({ default: module.TasksPage })));
const TaskEditorPage = lazy(() => import('../pages/TaskEditorPage').then((module) => ({ default: module.TaskEditorPage })));
const RunsPage = lazy(() => import('../pages/RunsPage').then((module) => ({ default: module.RunsPage })));
const SchedulesPage = lazy(() => import('../pages/SchedulesPage').then((module) => ({ default: module.SchedulesPage })));
const CodexPage = lazy(() => import('../pages/CodexPage').then((module) => ({ default: module.CodexPage })));
const EventsPage = lazy(() => import('../pages/EventsPage').then((module) => ({ default: module.EventsPage })));
const AgentsPage = lazy(() => import('../pages/AgentsPage').then((module) => ({ default: module.AgentsPage })));
const UsagePage = lazy(() => import('../pages/UsagePage').then((module) => ({ default: module.UsagePage })));
const SettingsPage = lazy(() => import('../pages/SettingsPage').then((module) => ({ default: module.SettingsPage })));
const ResourcePlaceholderPage = lazy(() => import('../pages/ResourcePlaceholderPage').then((module) => ({ default: module.ResourcePlaceholderPage })));

export function AppShell() {
  const setCommandOpen = useUiStore((state) => state.setCommandOpen);
  const location = useLocation();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') {
        event.preventDefault();
        window.location.hash = '#/tasks/new';
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setCommandOpen]);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <Topbar />
        <main className="content-scroll">
          <div className="content-inner" key={location.pathname}>
            <Suspense fallback={<Skeleton rows={6} />}>
              <Routes>
                <Route index element={<Navigate to="/overview" replace />} />
                <Route path="/overview" element={<OverviewPage />} />
                <Route path="/inbox" element={<InboxPage />} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/tasks/new" element={<TaskEditorPage />} />
                <Route path="/tasks/:id/edit" element={<TaskEditorPage />} />
                <Route path="/runs" element={<RunsPage />} />
                <Route path="/schedules" element={<SchedulesPage />} />
                <Route path="/rechecks" element={<SchedulesPage mode="rechecks" />} />
                <Route path="/codex" element={<CodexPage />} />
                <Route path="/events" element={<EventsPage />} />
                <Route path="/agents" element={<AgentsPage />} />
                <Route path="/usage" element={<UsagePage />} />
                <Route path="/channels" element={<ResourcePlaceholderPage kind="channels" />} />
                <Route path="/plugins" element={<ResourcePlaceholderPage kind="plugins" />} />
                <Route path="/services" element={<ResourcePlaceholderPage kind="services" />} />
                <Route path="/diagnostics" element={<ResourcePlaceholderPage kind="diagnostics" />} />
                <Route path="/settings/*" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/overview" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
      <DetailPanel />
      <CommandPalette />
      <ToastViewport />
    </div>
  );
}
