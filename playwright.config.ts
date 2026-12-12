import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4321', viewport: { width: 1440, height: 900 }, trace: 'off' },
  // Tests run against the built site (npm run build first).
  webServer: {
    command: 'npx astro preview --port 4321',
    url: 'http://localhost:4321/index-tff/',
    reuseExistingServer: !process.env.CI,
  },
});
