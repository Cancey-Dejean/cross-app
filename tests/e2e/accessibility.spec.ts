// Checks every kind of page shares: a title of its own, the language, one main
// landmark and one top heading for screen readers; reflow at 320 pixels
// (WCAG 1.4.10); and the not-found and admin pages, which have no spec of
// their own. Each page's own spec runs axe on its states.
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";

/** Each kind of page, its title, its top heading, and when it is ready. */
const PAGES = [
  { path: "/", title: "Cross App", h1: "Ask a question. Read the passage." },
  { path: "/search?q=pig", title: "Search · Cross App", h1: "pig", ready: "2 passages, keyword only" },
  { path: "/search", title: "Search · Cross App", h1: "Search", ready: "Search the Bible" },
  { path: "/bible/bsb/mark/7#verse-19", title: "Mark 7 (BSB) · Cross App", h1: "Mark 7" },
  { path: "/compare/mark/7?verses=19", title: "Compare Mark 7 · Cross App", h1: "Compare Mark 7:19" },
  {
    path: "/explore/MRK.7.19",
    title: "Cross-references from Mark 7:19 · Cross App",
    h1: "Cross-references from Mark 7:19",
  },
  { path: "/admin/embeddings", title: "Embeddings · Admin · Cross App", h1: "Cross App admin" },
  { path: "/admin/sign-in", title: "Sign in · Admin · Cross App", h1: "Cross App admin" },
  { path: "/bible/bsb/mark/99", title: "Page not found · Cross App", h1: "Page not found" },
  { path: "/no/such/page", title: "Page not found · Cross App", h1: "Page not found" },
] as const;

async function open(page: Page, { path, h1, ...rest }: (typeof PAGES)[number]) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
  if ("ready" in rest) await expect(page.getByText(rest.ready).first()).toBeVisible();
}

test("every page has its own title, one main landmark and one top heading", async ({ page }) => {
  for (const entry of PAGES) {
    await open(page, entry);
    await expect(page).toHaveTitle(entry.title);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCount(1);
  }
});

test("every page fits 320 pixels without sideways scrolling", async ({ page }) => {
  // WCAG 1.4.10: 1280 pixels at 400% zoom.
  await page.setViewportSize({ width: 320, height: 640 });
  for (const entry of PAGES) {
    await open(page, entry);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(overflow, entry.path).toBeLessThanOrEqual(0);
  }
});

test("an unknown address shows the app's not-found page, with a way back", async ({ page }) => {
  await page.goto("/no/such/page");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1 })).toHaveText("Page not found");
  await expect(main).toContainText("This page could not be found.");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await main.getByRole("link", { name: "search the Bible" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("searchbox")).toBeVisible();
});

test("the admin pages say sign-in is not set up, and show nothing else", async ({ page }) => {
  // The browser tests run without Clerk's keys (playwright.config.ts), as in CI.
  for (const path of ["/admin/embeddings", "/admin/sign-in", "/admin/sign-up"]) {
    await page.goto(path);
    // Next.js adds its own empty alert, for route changes.
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Sign-in is not set up");
    await expect(page.getByRole("table")).toHaveCount(0);
    await expect(page.getByRole("button")).toHaveCount(0);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0);
    expect((await axe(page).analyze()).violations).toEqual([]);
  }
});
