import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: "http://127.0.0.1:5178", channel: "msedge" },
  projects: [
    { name: "Desktop", use: { viewport: { width: 1440, height: 900 } } },
    { name: "Mobile", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: {
    command: "npm run dev -- --mode demo --host 127.0.0.1 --port 5178 --strictPort",
    url: "http://127.0.0.1:5178",
    reuseExistingServer: true,
  },
});
