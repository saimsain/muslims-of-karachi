import { expect, type Browser, type Page } from "@playwright/test";
let n = 0;
/** A separate visitor with their own address, so tests do not use up each other's rate limits. */
export async function visitor(browser: Browser, seed: number): Promise<Page> {
  const ctx = await browser.newContext({ extraHTTPHeaders: { "x-real-ip": `10.${seed}.0.${++n}` } });
  // That extra header makes the browser ask the map server for permission first, which it refuses. Playwright answers for it here.
  await ctx.route("https://tiles.openfreemap.org/**", (r) => r.continue());
  return ctx.newPage();
}
export async function register(page: Page, name: string, phone: string) {
  await page.getByRole("button", { name: "New here? Make an account" }).click({ timeout: 2000 }).catch(() => {});
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Mobile number or email").fill(phone);
  await page.getByLabel("Password").fill("a good password");
  await page.getByRole("button", { name: "Make an account", exact: true }).click();
}
export async function moderator(page: Page) {
  await page.goto("/sign-in?next=/moderate");
  await page.getByLabel("Mobile number or email").fill("0300 9990000");
  await page.getByLabel("Password").fill("moderator-test");
  await page.getByRole("button", { name: "Sign in", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Moderation", level: 1 })).toBeVisible();
}
export const item = (page: Page, text: string | RegExp) => page.locator("main li").filter({ hasText: text });
