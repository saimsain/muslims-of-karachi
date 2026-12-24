import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { moderator, visitor } from "./helpers";
const SLUG = "a-f-o-h-s-masjid-askari-5";
test("a mosque has a poster to print, on one page", async ({ page }) => {
  await page.goto(`/m/${SLUG}`);
  await expect(page.getByRole("button", { name: "Make a picture for WhatsApp" })).toHaveCount(0);
  await page.getByRole("link", { name: "Poster for the notice board" }).click();
  await expect(page.getByTestId("poster").getByRole("img")).toHaveAttribute("aria-label", new RegExp(`/m/${SLUG}$`));
  // The longest names still leave room for everything on the sheet.
  for (const slug of ["masjid-gulshan-e-rabia-9", "masjid-gulshan-e-osman-6", "masjid-shah-latif-town", "jamia-masjid-al-falah-memon-colony-block-3-3-ayesha-manzil", SLUG]) {
    await page.goto(`/m/${slug}/poster`);
    await page.emulateMedia({ media: "print" });
    const room = await page.getByTestId("poster").evaluate(async (el) => { await document.fonts.ready; return { over: el.scrollHeight - el.clientHeight, qr: el.querySelector("svg")!.getBoundingClientRect().width / el.clientWidth }; });
    expect(room.over, slug).toBeLessThanOrEqual(0);
    expect(room.qr, slug).toBeGreaterThan(0.35);
  }
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});
test("fresh times can be made into a picture", async ({ browser }) => {
  const page = await visitor(browser, 41);
  await moderator(page);
  await page.goto(`/m/${SLUG}/correct`);
  await page.getByLabel("Zuhr").fill("13:30");
  await page.getByLabel("Maghrib jamaat").selectOption("offset");
  await page.getByRole("button", { name: "Send correction" }).click();
  await expect(page.getByText("Your correction was sent")).toBeVisible();
  await page.goto("/moderate");
  await page.locator("main li").filter({ hasText: /A\.F\.O\.H\.S/ }).getByRole("button", { name: "Apply" }).first().click();
  await expect(async () => { await page.goto(`/m/${SLUG}`); await expect(page.getByRole("button", { name: "Make a picture for WhatsApp" })).toBeVisible({ timeout: 1000 }); }).toPass();
  await page.getByRole("button", { name: "Make a picture for WhatsApp" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Save the picture" }).click()]);
  expect(file.suggestedFilename()).toBe(`${SLUG}.png`);
  const png = readFileSync(await file.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1080, 1350]);
});
