import { defineConfig, devices } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';

const cachedChromium = process.env.LOCALAPPDATA
  ? path.join(
      process.env.LOCALAPPDATA,
      'ms-playwright',
      'chromium-1248',
      'chrome-win64',
      'chrome.exe',
    )
  : undefined;

const executablePath =
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (cachedChromium && fs.existsSync(cachedChromium) ? cachedChromium : undefined);

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    launchOptions: executablePath ? { executablePath } : undefined,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
