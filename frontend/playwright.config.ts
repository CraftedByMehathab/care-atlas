import { defineConfig, devices } from "@playwright/test";
import { testEnv } from "./tests/e2e/test-env";

// Set E2E_BASE_URL to test a server that is already running, such as the container.
const externalServer = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  use: { baseURL: externalServer ?? testEnv.AUTH_URL },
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
  webServer: externalServer
    ? undefined
    : {
        command: "npm run build && npm run start -- --port 3100",
        url: testEnv.AUTH_URL,
        env: testEnv,
        timeout: 180_000,
        reuseExistingServer: false,
      },
});
