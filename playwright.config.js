import { defineConfig } from '@playwright/test';

const phone = { viewport: { width: 412, height: 915 }, hasTouch: true };
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  timeout: 10_000,
  use: { baseURL: 'http://localhost:8179', serviceWorkers: 'block', ...phone },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', ...phone } },
    { name: 'webkit', use: { browserName: 'webkit', ...phone } },
  ],
  webServer: { command: 'node tools/serve.mjs', url: 'http://localhost:8179/tests/e2e/store.html', reuseExistingServer: false },
});
