import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: { baseURL: "http://127.0.0.1:5173", channel: "msedge" },
  projects: [
    { name: "Desktop", use: { ...devices["Desktop Edge"] } },
    { name: "Mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: process.env.PHISHLENS_PYTHON
        ? '"' + process.env.PHISHLENS_PYTHON + '" -m uvicorn app.main:app --no-access-log'
        : (process.platform === "win32" ? "venv\\Scripts\\python.exe" : "venv/bin/python") + " -m uvicorn app.main:app --no-access-log",
      cwd: "../backend",
      url: "http://127.0.0.1:8000/api/health",
      reuseExistingServer: true,
    },
    {
      command: "npm run dev -- --host 127.0.0.1 --strictPort",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: true,
    },
  ],
});
