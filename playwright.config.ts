import { defineConfig } from "@playwright/test";

// Browser tests run against the real static export (demo variant, no backend needed).
// An installed Chrome/Edge is used because the Chromium bundled with Playwright cannot decode H.264.
const channel = process.env.PW_CHANNEL ?? (process.platform === "win32" ? "msedge" : "chrome");
const PORT = Number(process.env.E2E_PORT ?? 4173); // another one if this port is taken or Windows still holds old connections to it (new ones then get no answer)
// The live variant (e2e/live) talks to a made-up backend inside the test, never to the real one. It is a build of its
// own, so on a computer these tests only run when asked for: E2E_LIVE=1.
const LIVE = !!(process.env.CI || process.env.E2E_LIVE), LIVE_PORT = Number(process.env.E2E_LIVE_PORT ?? 4174);
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const reuseExistingServer = !process.env.CI;

export default defineConfig({
  testDir: "e2e",
  timeout: 45_000,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 1 : undefined, // several videos decoding at once make the shared CI machine flaky
  reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list", // "github": failures become annotations on the run
  use: { baseURL: `http://127.0.0.1:${PORT}`, channel, trace: "retain-on-failure" },
  projects: [
    { name: "phone", testIgnore: "live/**", use: phone },
    { name: "desktop", testIgnore: "live/**", use: { viewport: { width: 1280, height: 800 } } },
    ...(LIVE ? [{ name: "live", testMatch: "live/*.spec.ts", use: { ...phone, locale: "de-DE", baseURL: `http://127.0.0.1:${LIVE_PORT}` } }] : []),
  ],
  webServer: [
    {
      // empty backend variables → demo mode with the bundled content
      command: `npx next build && node scripts/serve-static.mjs out-e2e ${PORT}`,
      env: { E2E: "1", NEXT_PUBLIC_SUPABASE_URL: "", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "", NEXT_PUBLIC_SUPABASE_ANON_KEY: "" },
      url: `http://127.0.0.1:${PORT}/`,
      timeout: 240_000,
      reuseExistingServer,
    },
    ...(LIVE
      ? [{
          command: `npx next build && node scripts/serve-static.mjs out-live ${LIVE_PORT}`,
          env: { E2E: "live", NEXT_PUBLIC_SUPABASE_URL: "https://backend.test", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test", NEXT_PUBLIC_SUPABASE_ANON_KEY: "" },
          url: `http://127.0.0.1:${LIVE_PORT}/`,
          timeout: 240_000,
          reuseExistingServer,
        }]
      : []),
  ],
});
