import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const isCI = Boolean(process.env.CI);

// `pnpm test:e2e` provides this from a throwaway local backend. The check stops
// the tests from ever running against a cloud deployment in `.env.local`.
const convexUrl = process.env.E2E_CONVEX_URL ?? "";
if (!convexUrl.startsWith("http://127.0.0.1:")) {
  throw new Error("Run the browser tests with `pnpm test:e2e`");
}

// Runs against a production build. Playwright's WebKit is not Safari.
export default defineConfig({
  testDir: "./tests/e2e",
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "chromium-375",
      use: { ...devices["Pixel 7"], viewport: { width: 375, height: 812 } },
    },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    // The throwaway backend's gateway secret, for `/api/search` (ADR 0015).
    // Clerk's keys are blanked, as in CI: Next.js keeps a variable that is
    // already set, even empty, over `.env.local`, so the admin pages always
    // show that sign-in is not set up.
    env: {
      NEXT_PUBLIC_CONVEX_URL: convexUrl,
      SEARCH_GATEWAY_SECRET: process.env.SEARCH_GATEWAY_SECRET ?? "",
      NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: "",
      CLERK_SECRET_KEY: "",
    },
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
