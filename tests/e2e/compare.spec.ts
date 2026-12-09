// The parallel comparison at /compare/[book]/[chapter]. Reads the committed
// fixtures, where the BSB has no Mark 7:16 or Romans 14:24–26 and the WEB has
// them. Every test also runs at 375px (see playwright.config.ts).
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";
import { bar } from "./reader-page";

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const row = (page: Page, n: number) => page.locator(`#verse-${n}`);
const status = (page: Page) => page.getByRole("main").getByRole("status");
const credits = (page: Page) => page.locator("main footer");
const controls = (page: Page) => page.getByRole("region", { name: "Comparison controls" });
const checkbox = (page: Page, name: "BSB" | "WEB") =>
  controls(page).getByRole("checkbox", {
    name: name === "BSB" ? "BSB, Berean Standard Bible" : "WEB, World English Bible",
  });

test("compares a search result's verses", async ({ page }) => {
  await page.goto("/search?q=Acts%2010:9-16");
  await page.getByRole("link", { name: "Compare: Acts 10:9–16" }).click();
  await expect(page).toHaveURL(/\/compare\/acts\/10\?verses=9-16$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compare Acts 10:9–16");
  await expect(status(page)).toHaveText("8 verses in BSB, WEB");
  await expect(rows(page)).toHaveCount(8);
  await expect(row(page, 9).getByRole("heading", { level: 3 })).toHaveText(["BSB", "WEB"]);
  await expect(credits(page)).toContainText("Berean Standard Bible (BSB). Public domain.");
  await expect(credits(page)).toContainText("World English Bible (WEB). Public domain.");
});

test("compares the reader's selected verse and explains a missing one", async ({ page }) => {
  await page.goto("/bible/web/mark/7#verse-16");
  await bar(page).getByRole("link", { name: "Compare" }).click();
  await expect(page).toHaveURL(/\/compare\/mark\/7\?verses=16$/);
  await expect(rows(page)).toHaveCount(1);
  await expect(row(page, 16)).toContainText("Mark 7:16 is not in the BSB");
  await expect(row(page, 16)).toContainText("If anyone has ears to hear");
});

test("the reader's bar compares the whole chapter or the targeted verse", async ({ page }) => {
  await page.goto("/bible/bsb/romans/14");
  const link = page.getByRole("region", { name: "Chapter controls" }).getByRole("link", { name: /^Compare/ });
  await expect(link).toHaveText("Compare translations");
  await expect(link).toHaveAttribute("href", "/compare/romans/14");
  await page.goto("/bible/bsb/romans/14#verse-25");
  await expect(link).toHaveText("Compare verse 25");
  await link.click();
  await expect(page).toHaveURL(/\/compare\/romans\/14\?verses=25$/);
  await expect(row(page, 25)).toContainText("Romans 14:25 is not in the BSB");
});

test("every number of a missing run is explained in its cell", async ({ page }) => {
  await page.goto("/compare/romans/14?verses=22-26");
  await expect(rows(page)).toHaveCount(5);
  for (const n of [24, 25, 26]) {
    await expect(row(page, n)).toContainText(`Romans 14:${n} is not in the BSB`);
  }
  await expect(page.getByText(/is not in the WEB/)).toHaveCount(0);
});

test("the range and translations change the address in place", async ({ page }) => {
  await page.goto("/bible/bsb/mark/7");
  await page.goto("/compare/mark/7?verses=14-18");
  await controls(page).getByRole("combobox", { name: "From verse" }).selectOption("16");
  await expect(page).toHaveURL(/\/compare\/mark\/7\?verses=16-18$/);
  await expect(rows(page)).toHaveCount(3);
  await controls(page).getByRole("combobox", { name: "To", exact: true }).selectOption("16");
  await expect(page).toHaveURL(/\?verses=16$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compare Mark 7:16");

  await checkbox(page, "BSB").uncheck();
  await expect(page).toHaveURL(/\?verses=16&translations=web$/);
  await expect(status(page)).toHaveText("1 verse in WEB");
  await expect(checkbox(page, "WEB")).toBeDisabled();
  await expect(credits(page)).not.toContainText("Berean");

  await controls(page).getByRole("button", { name: "Whole chapter" }).click();
  await expect(page).toHaveURL(/\/compare\/mark\/7\?translations=web$/);
  await expect(rows(page)).toHaveCount(37);

  // The changes replaced the comparison's entry, so Back leaves it.
  await page.goBack();
  await expect(page).toHaveURL(/\/bible\/bsb\/mark\/7$/);
});

test("shows the whole chapter for a range it doesn't have", async ({ page }) => {
  await page.goto("/compare/mark/7?verses=30-40&translations=kjv");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "“30-40” isn’t a verse range in Mark 7. It runs from verse 1 to 37. Showing the whole chapter.",
  );
  await expect(status(page)).toHaveText("37 verses in BSB, WEB");
});

test("opens the first translation's chapter at the first verse", async ({ page }) => {
  await page.goto("/compare/mark/7?verses=14-18&translations=web");
  await expect(page.getByRole("link", { name: "Open chapter" })).toHaveAttribute(
    "href",
    "/bible/web/mark/7#verse-14",
  );
  await page.goto("/compare/mark/7");
  await expect(page.getByRole("link", { name: "Open chapter" })).toHaveAttribute("href", "/bible/bsb/mark/7");
});

test("a new chapter is a new history entry and keeps the translations", async ({ page }) => {
  await page.goto("/compare/mark/7?translations=web");
  await controls(page).getByRole("combobox", { name: "Book" }).selectOption("romans");
  await expect(page).toHaveURL(/\/compare\/romans\/14\?translations=web$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/compare\/mark\/7\?translations=web$/);
});

test("works by keyboard: Space toggles a translation and focus stays", async ({ page, browserName }) => {
  await page.goto("/compare/mark/7?verses=14-18");
  await controls(page).getByRole("combobox", { name: "To", exact: true }).focus();
  // WebKit skips links and buttons on Tab unless Option is held, as Safari does.
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(controls(page).getByRole("button", { name: "Whole chapter" })).toBeFocused();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(checkbox(page, "BSB")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page).toHaveURL(/translations=web$/);
  await expect(checkbox(page, "BSB")).toBeFocused();
  await expect(checkbox(page, "BSB")).not.toBeChecked();
});

test("names columns once on wide screens and in each cell on narrow ones", async ({ page }) => {
  await page.goto("/compare/mark/7?verses=14-18");
  const wide = page.viewportSize()!.width >= 1024;
  const pinned = page.getByText("Berean Standard Bible BSB", { exact: true });
  const label = row(page, 14).getByRole("heading", { level: 3, name: "BSB" });
  if (wide) {
    await expect(pinned).toBeVisible();
    const [bsb, web] = await row(page, 14).locator(":scope > div > div").all();
    expect((await bsb.boundingBox())!.y).toBe((await web.boundingBox())!.y);
  } else {
    await expect(pinned).toBeHidden();
    await expect(label).toBeVisible();
  }
});

// The proxy refuses what cannot exist with a 404; Mark 8 is in the canon but not
// stored here, so its page says so with status 200 (see the reader's page).
for (const [path, status] of [
  ["/compare/mark/99", 404],
  ["/compare/mark/07", 404],
  ["/compare/nothing/1", 404],
  ["/compare/mark/8", 200],
] as const) {
  test(`shows the not-found page for ${path}, with status ${status}`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(status);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.locator("[id^=verse-]")).toHaveCount(0);
  });
}

test("fits a phone and has no console errors or axe violations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.setViewportSize({ width: 375, height: 812 });
  for (const path of [
    "/compare/mark/7?verses=14-18",
    "/compare/romans/14?verses=22-26&translations=bsb",
    "/compare/psalms/3",
    "/compare/mark/7?verses=99",
    "/bible/bsb/mark/7#verse-16",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("has no axe violations on a wide screen", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/compare/mark/7?verses=14-18");
  expect((await axe(page).analyze()).violations).toEqual([]);
});
