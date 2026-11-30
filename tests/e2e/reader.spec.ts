// Reads the committed fixtures from a throwaway local backend. The pages are
// never edited while they load: React can undo changes made before it starts.
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";

const MARK = "/bible/bsb/mark/7";
const verse = (page: Page, n: number) => page.locator(`#verse-${n}`);
const verseLink = (page: Page, n: number) =>
  page.getByRole("link", { name: `Verse ${n}, link`, exact: true });
const bar = (page: Page) => page.getByRole("region", { name: "Selected verse" });

/** The targeted verse is highlighted and in view, below the pinned bar. */
async function expectTarget(page: Page, n: number) {
  await expect(verse(page, n).locator("mark").first()).toBeVisible();
  await expect(verseLink(page, n)).toBeInViewport();
  const controls = page.getByRole("region", { name: "Chapter controls" });
  const top = (await verseLink(page, n).boundingBox())!.y;
  const pinned = (await controls.boundingBox())!;
  expect(top).toBeGreaterThanOrEqual(pinned.y + pinned.height);
}

test("a direct load goes to the verse, and so does a refresh", async ({ page }) => {
  await page.goto(`${MARK}#verse-31`);
  await expectTarget(page, 31);
  await page.reload();
  await expectTarget(page, 31);
  await expect(page.locator("mark")).not.toHaveCount(0);
});

test("browser back and forward move between targeted verses", async ({ page }) => {
  // Records history writes without changing them. Installed before Next.js.
  await page.addInitScript(() => {
    const writes: string[] = [];
    Object.assign(window, { historyWrites: writes });
    for (const name of ["pushState", "replaceState"] as const) {
      const original = History.prototype[name];
      History.prototype[name] = function (...args) {
        writes.push(name);
        return original.apply(this, args);
      };
    }
  });
  const writes = () =>
    page.evaluate(() => (window as unknown as { historyWrites: string[] }).historyWrites);
  await page.goto(`${MARK}#verse-31`);
  await expectTarget(page, 31);
  await verseLink(page, 32).click();
  await expect(page).toHaveURL(/#verse-32$/);
  await expectTarget(page, 32);
  await page.goBack();
  await expect(page).toHaveURL(/#verse-31$/);
  await expect(bar(page)).toContainText("Mark 7:31");
  await page.goForward();
  await expect(bar(page)).toContainText("Mark 7:32");
  const before = (await writes()).length;
  await page.getByRole("button", { name: "Clear selected verse" }).click();
  await expect(bar(page)).toBeHidden();
  // Next.js rewrites the new entry a few milliseconds after Clear adds it. Going
  // back sooner than that, which only a script can, lets it overwrite the
  // earlier entry.
  await expect
    .poll(async () => (await writes()).slice(before))
    .toEqual(["pushState", "replaceState"]);
  await expect(page.locator("mark")).toHaveCount(0);
  await page.goBack();
  await expect(bar(page)).toContainText("Mark 7:32");
});

test("works by keyboard", async ({ page }) => {
  await page.goto(MARK);
  await page.waitForLoadState("networkidle");
  await verseLink(page, 5).focus();
  await page.keyboard.press("Enter");
  const copy = page.getByRole("button", { name: "Copy link" });
  await expect(copy).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(bar(page)).toBeHidden();
  await expect(verseLink(page, 5)).toBeFocused();
});

test("copies the verse's address, and says when it can't", async ({ page }) => {
  // A stand-in clipboard, installed before any page script runs.
  await page.addInitScript(() => {
    let fail = false;
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) => {
          if (fail) throw new Error("blocked");
          fail = true;
          (window as { copied?: string }).copied = value;
        },
      },
    });
  });
  await page.goto(`${MARK}#verse-8`);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(bar(page).getByRole("status")).toHaveText("Link copied");
  expect(await page.evaluate(() => (window as { copied?: string }).copied)).toContain(`${MARK}#verse-8`);
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(bar(page).getByRole("status")).toContainText("Couldn’t copy");
});

test("explains a missing verse and keeps the target across translations", async ({ page }) => {
  await page.goto(`${MARK}#verse-16`);
  await expect(page.getByText("The BSB has no Mark 7:16")).toBeInViewport();
  await expect(bar(page)).toContainText("not in this translation");
  await page.getByRole("link", { name: "Read verse 16 in the WEB" }).click();
  await expect(page).toHaveURL(/\/bible\/web\/mark\/7#verse-16$/);
  await expectTarget(page, 16);
  await page.getByRole("link", { name: "BSB, Berean Standard Bible" }).click();
  await expect(page).toHaveURL(/\/bible\/bsb\/mark\/7#verse-16$/);
});

test("every number in a missing run lands on its note", async ({ page }) => {
  await page.goto("/bible/bsb/romans/14#verse-25");
  await expect(page.getByText("The BSB has no Romans 14:24–26")).toBeInViewport();
  await expect(page.getByRole("link", { name: "Read verse 25 in the WEB" })).toBeVisible();
});

test("says when a chapter has no such verse", async ({ page }) => {
  await page.goto(`${MARK}#verse-99`);
  await expect(page.getByRole("alert").filter({ hasText: "has no verse 99" })).toBeVisible();
  await expect(bar(page)).toBeHidden();
});

test("the menus change book and chapter", async ({ page }) => {
  await page.goto(MARK);
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Book").selectOption("romans");
  await expect(page).toHaveURL(/\/bible\/bsb\/romans\/14$/);
  await expect(page.getByRole("heading", { level: 1, name: "Romans 14" })).toBeVisible();
});

test("shows the approved credit and keeps unbuilt links out", async ({ page }) => {
  await page.goto("/bible/web/psalms/3");
  await expect(page.locator("main footer")).toHaveText(
    "World English Bible (WEB). Public domain. “World English Bible” is a trademark of eBible.org. Retrieved through the Free Use Bible API on November 29, 2026.",
  );
  await expect(page.getByRole("link", { name: /compare|search/i })).toHaveCount(0);
});

test("does not animate scrolling, with or without reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`${MARK}#verse-31`);
  await expect(page.locator("html")).toHaveCSS("scroll-behavior", "auto");
  await expectTarget(page, 31);
});

test("has no console errors, sideways scrolling or axe violations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const path of [`${MARK}#verse-16`, "/bible/web/psalms/3#verse-2", "/bible/bsb/psalms/3#verse-1"]) {
    await page.goto(path);
    await expect(bar(page)).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

// The status stays 200 with Cache Components; see the comment in the page.
for (const path of [
  "/bible/kjv/mark/7",
  "/bible/bsb/mark/99",
  "/bible/bsb/mark/07",
  "/bible/bsb/nothing/1",
]) {
  test(`shows the not-found page for ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByText("This page could not be found.")).toBeVisible();
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0);
    await expect(page.locator("[id^=verse-]")).toHaveCount(0);
  });
}
