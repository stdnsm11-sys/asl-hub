import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';

// WebKit (the engine in iPad Safari) runs when it is installed, e.g. in GitHub Actions.
const browsersPath = process.env.PLAYWRIGHT_BROWSERS_PATH || '';
const hasWebKit = process.env.CI || (browsersPath && fs.existsSync(browsersPath) && fs.readdirSync(browsersPath).some((d) => d.startsWith('webkit')));

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  use: { baseURL: 'http://localhost:4173', serviceWorkers: 'allow' },
  webServer: { command: 'npm run build && npm run preview', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI, timeout: 120000 },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] } } },
    ...(hasWebKit ? [{ name: 'webkit-ipad', use: { ...devices['iPad (gen 7) landscape'] } }] : [])
  ]
});
