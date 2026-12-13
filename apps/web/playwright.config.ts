import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against a running stack (API on :4000 + Vite on :5173, or set E2E_BASE_URL).
 * Set CHROME_PATH to use a system Chrome instead of Playwright's bundled browser.
 */
const executablePath = process.env.CHROME_PATH || undefined;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    launchOptions: executablePath ? { executablePath, args: ['--no-sandbox'] } : {},
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : [
        { command: 'npm run dev -w @recess/server', cwd: '../..', url: 'http://localhost:4000/api/health', reuseExistingServer: true, timeout: 60_000 },
        { command: 'npm run dev -w @recess/web', cwd: '../..', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000 },
      ],
});
