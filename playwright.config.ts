import { defineConfig, devices } from "@playwright/test";
// Runs against the production build with a throwaway embedded database: `npm run build` first.
const PORT = Number(process.env.E2E_PORT ?? 3100);
export default defineConfig({
  testDir: "e2e", timeout: 45_000, expect: { timeout: 10_000 }, workers: 2, fullyParallel: false, retries: 0, reporter: "list",
  // PLAYWRIGHT_CHANNEL=chrome uses the Chrome already installed instead of a downloaded browser.
  use: { channel: process.env.PLAYWRIGHT_CHANNEL, baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure", launchOptions: { args: ["--enable-gpu", `--use-angle=${process.platform === "win32" ? "d3d11" : "swiftshader"}`, "--enable-unsafe-swiftshader"] } },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /phone/ }, { name: "phone", use: { ...devices["Pixel 7"] }, testMatch: /phone/ }],
  webServer: { command: `npx next start -p ${PORT}`, url: `http://localhost:${PORT}/api/mosques`, reuseExistingServer: false, timeout: 60_000, env: { ALLOW_EMBEDDED_DB: "1", EMBEDDED_DB_DIR: ".data-e2e/pg", TRUSTED_IP_HEADER: "x-real-ip", APP_SECRET: "end-to-end-tests-only-secret-value" } },
});
