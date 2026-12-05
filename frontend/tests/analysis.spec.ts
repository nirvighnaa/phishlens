import { test, expect } from "@playwright/test";

test("landing fits the viewport and validates the demo input", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", {
    name: "Detect suspicious links before they become a problem.",
  })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  );
  await page.getByLabel("URL to analyze").fill("ftp://example.com");
  await page.getByRole("button", { name: "Analyze URL", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Only HTTP and HTTPS");
  await expect(page.getByLabel("URL to analyze")).toBeFocused();
  await page.getByLabel("URL to analyze").fill("https://example.org");
  await page.getByRole("button", { name: "Analyze URL", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Demo mode can only analyze the example");
});

test("replays the mock scan then exposes the result and technical fields", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try an example" }).click();
  const start = Date.now();
  await page.getByRole("button", { name: "Analyze URL", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Parsing URL");
  await expect(page.getByRole("status")).toContainText("Checking host");
  await expect(page.getByRole("status")).toContainText("Scoring");
  await expect(page).toHaveURL(/\/result\/a1b2c3$/);
  expect(Date.now() - start).toBeGreaterThanOrEqual(1400);
  await expect(page.getByRole("heading", { name: "Analysis result" })).toBeVisible();
  await expect(page.getByLabel("Risk score: 78 out of 100")).toBeVisible();
  await expect(page.locator(".score-number")).toHaveText("78");
  await expect(page.getByText("Many subdomains")).toBeVisible();
  await expect(page.getByText("Confidence")).toContainText("86%");
  await page.locator(".segment-domain").focus();
  await expect(page.getByText("Registered domain · the main destination name")).toBeVisible();
  await page.getByRole("button", { name: "Technical", exact: true }).click();
  await expect(page.getByText("Hostname", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Basic", exact: true }).click();
  await expect(page.getByText("Hostname", { exact: true })).toHaveCount(0);
});

test("dashboard derives stats from scans and history clears them", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "No scans yet" })).toBeVisible();
  await page.getByRole("link", { name: "Start a scan" }).click();
  await page.getByRole("button", { name: "Try an example" }).click();
  await page.getByRole("button", { name: "Analyze URL", exact: true }).click();
  await expect(page.locator(".score-number")).toHaveText("78");
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.locator(".stats .card").nth(0)).toHaveText("Total1");
  await expect(page.locator(".stats .risk-high")).toHaveText("high1");
  await expect(page.getByRole("table")).toContainText("78");
  await page.getByRole("link", { name: "History" }).click();
  await page.reload();
  await expect(page.getByRole("table")).toContainText("evil-site");
  await page.getByRole("button", { name: "Clear history" }).click();
  await expect(page.getByRole("heading", { name: "No scans yet" })).toBeVisible();
});
