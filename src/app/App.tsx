import { HashRouter } from 'react-router-dom';
import { AppProviders } from './providers';
import { AppShell } from '../layouts/AppShell';

export function App() {
  return (
    <AppProviders>
      <HashRouter>
        <AppShell />
      </HashRouter>
    </AppProviders>
  );
}
