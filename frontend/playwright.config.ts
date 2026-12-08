import { defineConfig, devices } from "@playwright/test";
import { testEnv } from "./tests/e2e/test-env";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  use: { baseURL: testEnv.AUTH_URL },
  projects: [
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 375, height: 812 },
      },
    },
    {
      name: "tablet",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 768, height: 1024 },
      },
    },
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
  ],
  webServer: {
    command: "npm run build && npm run start -- --port 3100",
    url: testEnv.AUTH_URL,
    env: testEnv,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
