import { defineConfig } from "@playwright/test";

export default defineConfig({
  projects: [{ name: "site", testDir: "test/browser" }, { name: "extension", testDir: "test/extension" }],
  fullyParallel: true,
  use: { channel: "chrome", baseURL: "http://127.0.0.1:8130", viewport: { width: 1280, height: 760 }, timezoneId: "Asia/Kolkata", locale: "en-US", serviceWorkers: "block" },
  webServer: { command: "node test/browser/server.mjs", url: "http://127.0.0.1:8130", reuseExistingServer: false },
});
