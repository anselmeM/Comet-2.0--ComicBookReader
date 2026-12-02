import { defineConfig, devices } from '@playwright/test';
import { randomBytes } from 'node:crypto';

/**
 * @file Playwright E2E Configuration
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  globalSetup: './e2e/global-setup.ts',
  // Slow machines cold-compile routes in dev; 60s gives headroom after the
  // global-setup pre-warm.
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 13'] },
    },
  ],

  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3100',
    reuseExistingServer: !process.env.CI,
    // Cold Turbopack compile (instrumentation + middleware + first page) can
    // take >60s on slower machines — default 60s times out. 5 min is safe.
    timeout: 300_000,
    env: {
      // Opt-in for the __COMET_TEST_BYPASS auth bypass (see src/lib/test-auth.ts).
      // Set ONLY here — never in deployed environments.
      E2E_TEST_MODE: 'true',
      // CI injects the real AUTH_SECRET as a secret. Locally it is usually
      // absent, which makes next-auth throw MissingSecret and every
      // auth-gated page fail to render. Generate a throwaway per run rather
      // than committing a literal that secret scanners would flag.
      AUTH_SECRET: process.env.AUTH_SECRET ?? randomBytes(32).toString('hex'),
    },
  },
});
