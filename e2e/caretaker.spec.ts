import { expect, test } from "@playwright/test";
import { item, moderator, register, visitor } from "./helpers";

test("claim, approve, edit, invite, accept, revoke", async ({ browser }) => {
  test.setTimeout(120_000);
  const imam = await visitor(browser, 3), mod = await visitor(browser, 4), guest = await visitor(browser, 5);
  mod.on("dialog", (d) => void d.accept());
  await imam.goto("/?q=ayesha korangi sector 32");
  await imam.locator("main li a").first().click();
  await imam.getByRole("link", { name: "Claim this mosque" }).click();
  await register(imam, "Imam Yusuf", "0300 1110001");
  await imam.getByLabel("Your role at the mosque").fill("Imam");
  await imam.getByLabel("Your mobile number").fill("0300 1110001");
  await imam.getByLabel("How can we check?").fill("Call the committee office any afternoon");
  await imam.getByRole("button", { name: "Send claim" }).click();
  await expect(imam.getByText("Your claim was sent")).toBeVisible();

  await moderator(mod);
  await item(mod, "Imam Yusuf").getByRole("button", { name: "Approve" }).click();
  await expect(item(mod, "Imam Yusuf").getByRole("button", { name: "Revoke and undo" })).toBeVisible();

  await imam.goto("/my-mosque");
  await imam.getByLabel("Isha").fill("20:30");
  await imam.getByLabel("Notes for visitors").fill("Gate closes at ten");
  await imam.getByRole("button", { name: "Save changes" }).click();
  await expect(imam.getByText("Your changes are live")).toBeVisible();
  await imam.getByLabel("Which mosque?").fill("Hira North Karachi 7D");
  await imam.getByRole("button", { name: /^Hira Masjid/ }).first().click();
  const link = await imam.getByLabel("Copy link").inputValue();
  expect(link).toContain("/invite/");

  await guest.goto(link);
  await expect(guest.getByRole("heading", { level: 1 })).toContainText("Ayesha Masjid has invited you");
  await register(guest, "Bilal Khan", "0300 1110002");
  await guest.getByRole("button", { name: "Accept and take on this page" }).click();
  await expect(guest.getByRole("heading", { level: 1, name: "My mosque" })).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Hira Masjid" })).toBeVisible();
  await guest.goto(link);
  await expect(guest.getByText("already been used")).toBeVisible();

  await mod.reload();
  await expect(item(mod, "Bilal Khan")).toContainText("Invited by Ayesha Masjid");
  await item(mod, "Imam Yusuf").getByRole("button", { name: "Revoke and undo" }).click();
  await expect(mod.getByRole("heading", { name: /Vouched for by a mosque that was revoked \(1\)/ })).toBeVisible();
  await imam.goto("/my-mosque");
  await expect(imam).toHaveURL(/sign-in/);
  await mod.goto("/?q=ayesha korangi sector 32");
  await mod.locator("main li a").first().click();
  await expect(mod.getByText("Gate closes at ten")).toHaveCount(0);
});
test("add a missing mosque with the map", async ({ browser }) => {
  const page = await visitor(browser, 6), mod = await visitor(browser, 7);
  await page.goto("/add");
  await register(page, "Noor Sender", "0300 1110013");
  await page.getByLabel("Name in English").fill("Masjid Test Noor");
  await page.getByRole("button", { name: "Send for checking" }).click();
  await expect(page.getByText("Place the pin on the map.")).toBeVisible();
  await page.locator(".maplibregl-canvas").waitFor();
  await page.locator(".maplibregl-canvas").focus();
  await page.keyboard.press("ArrowUp");
  // A tap brings that spot under the pin, for anyone who finds dragging hard.
  await page.locator(".maplibregl-canvas").click({ position: { x: 90, y: 90 } });
  await expect(async () => {
    await page.getByRole("button", { name: "Send for checking" }).click();
    await expect(page.getByText("A moderator will check it")).toBeVisible({ timeout: 2500 });
  }).toPass({ timeout: 20_000 });
  await moderator(mod);
  await expect(item(mod, "Sent by Noor Sender")).toContainText("Masjid Test Noor");
  await item(mod, "Sent by Noor Sender").getByRole("button", { name: "Put on the map" }).click();
  await expect(item(mod, "Sent by Noor Sender")).toHaveCount(0);
  await page.goto("/?q=test noor");
  await expect(page.locator("main li")).toHaveCount(1);
});
