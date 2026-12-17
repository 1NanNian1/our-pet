import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  outputDir: ".playwright-out",
  timeout: 120_000,
  expect: { timeout: 12_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3200",
    channel: "msedge",
    headless: true,
    viewport: { width: 390, height: 844 },
    locale: "zh-CN",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command: "npm run build && npm run start -- -p 3200",
    url: "http://127.0.0.1:3200",
    reuseExistingServer: true,
    timeout: 180_000,
    env: {
      // 强制走本地演示模式，保证 e2e 不依赖真实 Supabase 项目
      NEXT_PUBLIC_SUPABASE_URL: "",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "",
    },
  },
});
