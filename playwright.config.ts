import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: process.env.WORKBENCH_E2E_URL || 'http://127.0.0.1:3391',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    colorScheme: 'dark',
    viewport: { width: 1440, height: 900 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'msedge' } }],
  webServer: process.env.WORKBENCH_E2E_URL
    ? undefined
    : {
        command: 'node e2e/fixture-server.mjs',
        url: 'http://127.0.0.1:3391',
        reuseExistingServer: true,
        timeout: 30000,
      },
});
