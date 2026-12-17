import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:4175', viewport: { width: 390, height: 844 }, hasTouch: true },
  webServer: {
    command: 'node server/serve.mjs',
    url: 'http://127.0.0.1:4175',
    env: { WAXBOOK_DB: ':memory:', WAXBOOK_PREVIEW: '' },
  },
});
