import { defineConfig, devices } from '@playwright/test'

const PORT = 4317
const SWIFTSHADER_ARGS = [
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
]

// The built app, not the dev server: the CSP and the service worker are the ones that ship.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // CI renders WebGL2 on SwiftShader (CPU), so run 1 worker with wider timeouts to avoid shader compilation contention; locally keep 2 workers.
  workers: process.env.CI ? 1 : 2,
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 30_000 : 15_000 },
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'e2e/report' }]],
  outputDir: 'e2e/results',
  use: {
    baseURL: `http://localhost:${PORT}/catalog/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'es-MX',
  },
  projects: [
    {
      name: 'desktop',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 860 },
        // Headless Chromium on Linux/CI needs SwiftShader for WebGL2; macOS keeps native GPU speed.
        ...(process.env.CI || process.platform === 'linux' ? { launchOptions: { args: SWIFTSHADER_ARGS } } : {}),
      },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/catalog/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
