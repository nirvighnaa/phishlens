import { test, expect } from "@playwright/test";

test("renders the real model and lexical signals for a novel URL", async ({ page, context }, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByLabel("URL to analyze").fill("http://verify.portal.account.case-7261.example.test/login?next=https%3A%2F%2Fexample.org");
  const response = page.waitForResponse((event) => event.url().endsWith("/api/analyze"));
  await page.getByRole("button", { name: "Analyze URL" }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole("heading", { name: "verify.portal.account.case-7261.example.test" })).toBeVisible();
  await expect(page.getByText("Embedded destination", { exact: true })).toBeVisible();
  await expect(page.getByText("Uncalibrated estimate from the hostname model.")).toBeVisible();
  await expect(page.getByRole("meter")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy report" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth)
  );
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copy report" }).click();
  await expect(page.getByText("Report copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Embedded destination");
  if (testInfo.project.name === "Desktop") {
    await page.locator("#results").screenshot({ path: testInfo.outputPath("dashboard.png") });
  }
  expect(errors).toEqual([]);
});

test("recovers from invalid input and clears opt-in history", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("URL to analyze").fill("ftp://example.com");
  await page.getByRole("button", { name: "Analyze URL" }).click();
  await expect(page.getByRole("alert")).toContainText("Only HTTP and HTTPS");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Standard URL" }).click();
  await page.getByRole("button", { name: "Analyze URL" }).click();
  await expect(page.getByRole("heading", { name: "example.com" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("phishlens-history-v1"))).toContain("example.com");
  await page.getByRole("button", { name: "Clear history" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("phishlens-history-v1"))).toBeNull();
  await page.getByText("Model performance and limitations").click();
  await expect(page.getByRole("table")).toBeVisible();
});
