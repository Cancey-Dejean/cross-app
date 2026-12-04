// The cross-reference graph from the committed fixtures on a throwaway local
// backend. Leviticus 11:2 has 14 references that resolve; Mark 7:15–19 is the
// seventh, and Deuteronomy 14:3–21 (19 verses) is too long to expand.
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";

const status = (page: Page) =>
  page.getByRole("region", { name: "Graph controls" }).getByRole("status");
const details = (page: Page) => page.getByRole("complementary", { name: "Details" });
const list = (page: Page) => page.getByRole("list", { name: "Cross-references from Leviticus 11:2" });
const node = (page: Page, label: string) =>
  page.getByRole("button", { name: new RegExp(`^${label} (Starting verse|Published)$`) });

test("starts with 12 references in the graph on wide screens, the list on phones", async ({
  page,
  isMobile,
}) => {
  await page.goto("/explore/LEV.11.2");
  await expect(page).toHaveTitle("Cross-references from Leviticus 11:2 · Cross App");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cross-references from Leviticus 11:2");
  await expect(status(page)).toHaveText(
    "Showing 12 linked passages. 14 published references start at this verse.",
  );
  const view = page.getByRole("group", { name: "View" });
  if (isMobile) {
    await expect(view.getByRole("button", { name: "list" })).toHaveAttribute("aria-pressed", "true");
    await expect(list(page).getByRole("listitem")).toHaveCount(12);
  } else {
    await expect(view.getByRole("button", { name: "graph" })).toHaveAttribute("aria-pressed", "true");
    await expect(node(page, "Mark 7:15–19")).toBeVisible();
    await expect(page.getByText("Solid line: published cross-reference")).toBeVisible();
  }
});

test("shows a reference's text, link and credit, never a score", async ({ page }) => {
  await page.goto("/explore/LEV.11.2?view=graph");
  await node(page, "Mark 7:15–19").click();
  await expect(node(page, "Mark 7:15–19")).toHaveAttribute("aria-pressed", "true");
  const panel = details(page);
  await expect(panel.getByRole("heading", { level: 2 })).toHaveText("Mark 7:15–19");
  await expect(panel).toContainText("Leviticus 11:2 → Mark 7:15–19");
  await expect(panel).toContainText("Bible Cross References (open-cross-ref), CC BY 4.0");
  // The BSB leaves Mark 7:16 out, so the WEB, which has every verse, is shown.
  await expect(panel).toContainText("that going into him can defile him");
  await expect(panel).toContainText("WEB");
  await expect(panel.getByRole("link", { name: "Open chapter: Mark 7:15–19" })).toHaveAttribute(
    "href",
    /\/bible\/(bsb|web)\/mark\/7#verse-15/,
  );
  await expect(panel.getByRole("link", { name: "Start graph here: Mark 7:15–19" })).toHaveAttribute(
    "href",
    "/explore/MRK.7.15",
  );
  await expect(page.getByRole("main")).toContainText("Retrieved through the Free Use Bible API on November 29, 2026.");
  await expect(page.locator("body")).not.toContainText(/score/i);
});

test("adds references on request and resets", async ({ page }) => {
  await page.goto("/explore/LEV.11.2?view=list");
  await page.getByRole("button", { name: "Show 2 more references" }).click();
  await expect(status(page)).toHaveText(
    "Showing 14 linked passages. 14 published references start at this verse.",
  );
  await expect(page.getByRole("button", { name: /Show \d more/ })).toHaveCount(0);

  await list(page).getByRole("button", { name: /^Mark 7:15–19/ }).click();
  await page.getByRole("button", { name: "Show its references: Mark 7:15–19" }).click();
  await expect(list(page).getByRole("button", { name: /^Romans 14:17 Published reference from Mark 7:15–19/ }))
    .toBeVisible();
  await expect(status(page)).toHaveText(
    "Showing 17 linked passages. 14 published references start at this verse.",
  );

  await list(page).getByRole("button", { name: /^Deuteronomy 14:3–21/ }).click();
  await page.getByRole("button", { name: "Show its references: Deuteronomy 14:3–21" }).click();
  await expect(page.getByText("References are added from passages of up to 10 verses.")).toBeVisible();

  await page.getByRole("button", { name: "Reset" }).click();
  await expect(status(page)).toHaveText(
    "Showing 12 linked passages. 14 published references start at this verse.",
  );
});

test("keeps the chosen view in the address, and works from the keyboard", async ({ page }) => {
  await page.goto("/explore/LEV.11.2");
  await page.getByRole("group", { name: "View" }).getByRole("button", { name: "graph" }).click();
  await expect(page).toHaveURL(/\?view=graph$/);
  const target = node(page, "Romans 14:14–15");
  await target.focus();
  await page.keyboard.press("Enter");
  await expect(target).toHaveAttribute("aria-pressed", "true");
  await expect(details(page).getByRole("heading", { level: 2 })).toHaveText("Romans 14:14–15");
  await expect(page.getByRole("button", { name: "Zoom In" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("group", { name: "View" }).getByRole("button", { name: "graph" }))
    .toHaveAttribute("aria-pressed", "true");
});

test("says so when no reference is stored, and refuses an unknown verse", async ({ page }) => {
  await page.goto("/explore/MRK.7.21");
  // The starting verse's text may still be loading, with its own status.
  await expect(page.getByRole("status").filter({ hasText: "cross-references" })).toHaveText(
    "No published cross-references from Mark 7:21 are stored.",
  );
  await expect(page.getByRole("main")).toContainText("Mark 7:21");
  await page.goto("/explore/MRK.7.99");
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(/Cross-references/);
});

test("is reached from a search result's list and from the reader", async ({ page }) => {
  await page.goto("/search?q=pig");
  await page.getByRole("button", { name: "Cross-references: Deuteronomy 14:8", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open graph from Deuteronomy 14:8" })).toHaveAttribute(
    "href",
    "/explore/DEU.14.8",
  );

  await page.goto("/bible/bsb/leviticus/11#verse-2");
  await expect(
    page.getByRole("region", { name: "Selected verse" }).getByRole("link", { name: "Cross-references" }),
  ).toHaveAttribute("href", "/explore/LEV.11.2");
});

test("has no console errors, sideways scrolling or axe violations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const view of ["graph", "list"]) {
    await page.goto(`/explore/LEV.11.2?view=${view}`);
    await expect(status(page)).toHaveAttribute("aria-busy", "false");
    await expect(page.getByText("Loading text…")).toHaveCount(0);
    expect((await axe(page).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});
