// The translation switch keeps the canonical verse (ADR 0003). Reads the
// committed fixtures, where the BSB has no Mark 7:16 or Romans 14:24–26 and the
// WEB has them. Every test also runs at 375px (see playwright.config.ts).
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";
import { bar, expectTarget, verseLink } from "./reader-page";

const option = (page: Page, name: "BSB" | "WEB") =>
  page
    .getByRole("navigation", { name: "Translation" })
    .getByRole("link", {
      name: name === "BSB" ? "BSB, Berean Standard Bible" : "WEB, World English Bible",
    });

/** Opens a page and waits until the switch points at its targeted verse. */
async function open(page: Page, path: string, other: "BSB" | "WEB", href: string) {
  await page.goto(path);
  await expect(option(page, other)).toHaveAttribute("href", href);
}

test("switching keeps the targeted verse", async ({ page }) => {
  await open(page, "/bible/bsb/mark/7#verse-31", "WEB", "/bible/web/mark/7#verse-31");
  await expect(option(page, "BSB")).toHaveAttribute("aria-current", "page");
  await option(page, "WEB").click();
  await expect(page).toHaveURL(/\/bible\/web\/mark\/7#verse-31$/);
  await expectTarget(page, 31);
  await expect(bar(page)).toContainText("Mark 7:31");
  await expect(option(page, "WEB")).toHaveAttribute("aria-current", "page");
});

test("follows a verse chosen on the page", async ({ page }) => {
  await page.goto("/bible/bsb/mark/7");
  await expect(option(page, "WEB")).toHaveAttribute("href", "/bible/web/mark/7");
  await page.waitForLoadState("networkidle");
  await verseLink(page, 5).click();
  await expect(option(page, "WEB")).toHaveAttribute("href", "/bible/web/mark/7#verse-5");
  await page.getByRole("button", { name: "Clear selected verse" }).click();
  await expect(option(page, "WEB")).toHaveAttribute("href", "/bible/web/mark/7");
});

test("explains a verse the other translation lacks, before and after switching", async ({ page }) => {
  await open(page, "/bible/web/mark/7#verse-16", "BSB", "/bible/bsb/mark/7#verse-16");
  await expect(bar(page)).toContainText("Mark 7:16 · not in the BSB");
  await option(page, "BSB").click();
  await expect(page).toHaveURL(/\/bible\/bsb\/mark\/7#verse-16$/);
  await expect(page.getByText("The BSB has no Mark 7:16")).toBeInViewport();
  await expect(bar(page)).toContainText("not in this translation");
  await expect(bar(page)).not.toContainText("not in the");
});

test("lands inside a missing run on its note", async ({ page }) => {
  await open(page, "/bible/web/romans/14#verse-25", "BSB", "/bible/bsb/romans/14#verse-25");
  await expect(bar(page)).toContainText("Romans 14:25 · not in the BSB");
  await option(page, "BSB").click();
  await expect(page.getByText("The BSB has no Romans 14:24–26")).toBeInViewport();
  await expect(page.getByRole("link", { name: "Read verse 25 in the WEB" })).toBeVisible();
});

test("Back and Forward move between translations at the same verse", async ({ page }) => {
  await open(page, "/bible/web/mark/7#verse-31", "BSB", "/bible/bsb/mark/7#verse-31");
  await option(page, "BSB").click();
  await expect(page).toHaveURL(/\/bible\/bsb\/mark\/7#verse-31$/);
  await expectTarget(page, 31);
  await page.goBack();
  await expect(page).toHaveURL(/\/bible\/web\/mark\/7#verse-31$/);
  await expect(bar(page)).toContainText("Mark 7:31");
  await expect(option(page, "WEB")).toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(page).toHaveURL(/\/bible\/bsb\/mark\/7#verse-31$/);
  await expect(bar(page)).toContainText("Mark 7:31");
  await expect(option(page, "BSB")).toHaveAttribute("aria-current", "page");
});

test("works by keyboard", async ({ page, browserName }) => {
  // Safari's Tab skips links unless Option is held, as WebKit's does here.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await open(page, "/bible/bsb/mark/7#verse-8", "WEB", "/bible/web/mark/7#verse-8");
  // The switch follows the chapter menu, the last menu in the bar, in tab order.
  await page.getByRole("region", { name: "Chapter controls" }).getByRole("combobox").last().focus();
  await page.keyboard.press(tab);
  await expect(option(page, "BSB")).toBeFocused();
  await page.keyboard.press(tab);
  await expect(option(page, "WEB")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/bible\/web\/mark\/7#verse-8$/);
  await expectTarget(page, 8);
});

test("fits a phone and has no console errors or axe violations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.setViewportSize({ width: 375, height: 812 });
  for (const [path, other, href] of [
    ["/bible/web/mark/7#verse-16", "BSB", "/bible/bsb/mark/7#verse-16"],
    ["/bible/bsb/mark/7#verse-16", "WEB", "/bible/web/mark/7#verse-16"],
    ["/bible/web/romans/14#verse-24", "BSB", "/bible/bsb/romans/14#verse-24"],
  ] as const) {
    await open(page, path, other, href);
    await expect(bar(page)).toBeVisible();
    const box = (await page.getByRole("navigation", { name: "Translation" }).boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    expect((await axe(page).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});
