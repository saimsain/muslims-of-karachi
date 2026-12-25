import { expect, test } from "@playwright/test";
import { register } from "./helpers";
test("list and map swap, a pin opens a card, and nothing scrolls sideways", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("main li")).toHaveCount(30);
  await page.locator("main li").nth(2).getByRole("button", { name: /Show on map/ }).click();
  await expect(page.locator(".maplibregl-canvas")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open", exact: true })).toBeVisible();
  // Once the map has moved to one corner of the city, the list says so and can be widened again.
  const swap = page.getByRole("button", { name: /^(List|Map)$/ });
  await expect(async () => {
    if (await page.getByRole("searchbox").isVisible()) await swap.click();
    await page.waitForTimeout(2500);
    await swap.click();
    await expect(page.getByRole("status").filter({ hasText: "in this part of the map" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 25_000 });
  await page.getByRole("button", { name: "Show them all" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^8,\d{3} mosques/ })).toBeVisible();
  for (const path of ["/", "/m/halari-memon-jama-masjid-halari-memon-society", "/m/halari-memon-jama-masjid-halari-memon-society/correct", "/add", "/sign-in", "/towns", "/about", "signed in", "/m/halari-memon-jama-masjid-halari-memon-society/correct", "/add"]) {
    if (path === "signed in") {
      await page.goto("/add");
      await register(page, "Phone Person", "0300 1110014");
      await page.getByLabel("Name in English").waitFor();
      continue;
    }
    await page.goto(path);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, path).toBeLessThanOrEqual(0);
  }
});
test("works offline after one visit", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise<void>((ok) => (navigator.serviceWorker.controller ? ok() : navigator.serviceWorker.addEventListener("controllerchange", () => ok())))));
  await page.reload();
  // The first mosques come with the page, so wait until the whole list has been put away.
  await expect.poll(() => page.evaluate(async () => !!(await caches.match("/api/mosques")))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("main li")).toHaveCount(30);
  await page.getByRole("searchbox").fill("bilal");
  await expect(page.locator("main li").first()).toContainText(/bilal|بلال/i);
  await page.goto("/towns/Lyari");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");
});
