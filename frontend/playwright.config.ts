import { defineConfig } from "@playwright/test";

// Exercise only public pages with new, signed-out browser contexts.
const target = new URL(process.env.SDV_REVIEW_URL || "http://127.0.0.1:3000");
const local = ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname);
if (target.username || target.password || target.pathname !== "/" || target.search || target.hash ||
    !(target.protocol === "https:" || (local && target.protocol === "http:"))) {
  throw new Error("Set SDV_REVIEW_URL to an HTTPS origin or a local HTTP origin.");
}

export default defineConfig({
  testDir: "./e2e",
  timeout: 90_000,
  expect: { timeout: 12_000 },
  workers: 1,
  use: { actionTimeout: 12_000, baseURL: target.origin, reducedMotion: "reduce", serviceWorkers: "block" },
  projects: [
    { name: "mobile-light", use: { viewport: { width: 375, height: 812 }, colorScheme: "light" } },
    { name: "desktop-dark", use: { viewport: { width: 1280, height: 900 }, colorScheme: "dark" } },
  ],
});
