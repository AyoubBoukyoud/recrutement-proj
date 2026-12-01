import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:3011', trace: 'retain-on-failure', actionTimeout: 30_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }, { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } }],
  webServer: [
    { command: 'bash scripts/start-e2e-api.sh', url: 'http://127.0.0.1:8011/up', reuseExistingServer: false, timeout: 60_000 },
    { command: 'npm run dev -- --hostname 127.0.0.1 --port 3011', url: 'http://127.0.0.1:3011/auth-phone', reuseExistingServer: false, timeout: 120_000,
      env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:8011/api', INTERNAL_API_URL: 'http://127.0.0.1:8011/api', NEXT_PUBLIC_USE_MOCKS: '0', NEXT_PUBLIC_SHOW_DEV_TOOLS: '0', NEXT_PUBLIC_ENABLE_PROTOTYPES: '0' } },
  ],
});
