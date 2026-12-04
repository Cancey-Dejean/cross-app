// Searches the committed fixtures on a throwaway local backend. It has no
// embedding model, so text searches run keyword only and never call OpenAI.
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";

const status = (page: Page) =>
  page.getByRole("region", { name: "Search results" }).getByRole("status");
const results = (page: Page) => page.getByRole("region", { name: "Search results" });
const rowLink = (page: Page, label: string) =>
  results(page).getByRole("heading", { level: 3, name: label }).getByRole("link");
const pane = (page: Page) => page.getByRole("article", { name: "Reading pane" });

test("searches from the landing page", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("pig");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(/\/search\?q=pig$/);
  await expect(status(page)).toHaveText("2 passages, keyword only");
  await expect(results(page).getByRole("note")).toContainText("Keyword matches only");
  await expect(results(page).getByRole("heading", { level: 2, name: "Keyword matches" })).toBeVisible();
  await expect(rowLink(page, "Leviticus 11:7")).toBeVisible();
  await expect(rowLink(page, "Deuteronomy 14:8")).toBeVisible();
});

test("searches from a landing page example", async ({ page }) => {
  // The question is a constant shared by server and client components. If it
  // is imported from a "use client" module, the server sees a client reference
  // and the link points at the reference's source text instead.
  const question = "What does the Bible say about eating pork?";
  await page.goto("/");
  const example = page.getByRole("link", { name: question, exact: true });
  await expect(example).toHaveAttribute(
    "href",
    "/search?q=What+does+the+Bible+say+about+eating+pork%3F",
  );
  await example.click();
  await expect(page).toHaveURL(/\/search\?q=What\+does\+the\+Bible\+say\+about\+eating\+pork%3F$/);
  await expect(page.getByRole("searchbox")).toHaveValue(question);
  await expect(status(page)).toHaveText("24 passages, keyword only");
});

test("checks the query before searching", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("searchbox").fill("a");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("search").getByRole("alert")).toHaveText("Type at least 2 characters");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page).toHaveURL(/\/$/);
});

test("shows an exact reference, without filters", async ({ page }) => {
  await page.goto("/search?q=Acts%2010:9-16&t=ot");
  await expect(status(page)).toHaveText("1 passage, exact reference");
  await expect(rowLink(page, "Acts 10:9–16")).toBeVisible();
  await expect(page.getByRole("group", { name: "Filter by testament" })).toHaveCount(0);
  await expect(
    results(page).getByRole("link", { name: "Open chapter: Acts 10:9–16" }),
  ).toHaveAttribute("href", "/bible/bsb/acts/10#verse-9");
});

test("says why a reference wasn't found", async ({ page }) => {
  await page.goto("/search?q=Acts%2010:99");
  await expect(page.getByText("That reference wasn’t found")).toBeVisible();
  await expect(page.getByText("Acts 10 has 48 verses.")).toBeVisible();
});

test("filters by testament and by book", async ({ page }) => {
  await page.goto("/search?q=unclean");
  await expect(status(page)).toContainText("keyword only");
  await page.getByRole("button", { name: "New Testament" }).click();
  await expect(page).toHaveURL(/[?&]t=nt/);
  await expect(page.getByRole("button", { name: "New Testament" })).toHaveAttribute("aria-pressed", "true");
  await expect(status(page)).toHaveText(/passages?, keyword only/);
  for (const label of await results(page).getByRole("heading", { level: 3 }).allTextContents()) {
    expect(label).toMatch(/^(Mark|Acts|Romans) /);
  }

  await page.getByLabel("Filter by book").selectOption("PSA");
  await expect(page).toHaveURL(/[?&]b=PSA/);
  await expect(page).not.toHaveURL(/[?&]t=/);
  await expect(page.getByText("Nothing in this part of the Bible")).toBeVisible();
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page).toHaveURL(/\/search\?q=unclean$/);
  await expect(status(page)).toContainText("keyword only");
});

test("shows ten results, then the rest", async ({ page }) => {
  await page.goto("/search?q=unclean");
  const more = page.getByRole("button", { name: /^Show \d+ more passages?$/ });
  await expect(more).toBeVisible();
  await expect(results(page).getByRole("heading", { level: 3 })).toHaveCount(10);
  await more.click();
  await expect(page).toHaveURL(/[?&]all=1/);
  await expect(more).toHaveCount(0);
  expect(await results(page).getByRole("heading", { level: 3 }).count()).toBeGreaterThan(10);
});

test("says when nothing matches", async ({ page }) => {
  await page.goto("/search?q=zebra");
  await expect(status(page)).toHaveText("No passages found");
  await expect(results(page).getByRole("heading", { name: "No passages found" })).toBeVisible();
});

test("asks a visitor to wait after too many searches", async ({ page }) => {
  // One tab may search 10 times at once, then once every 3 seconds
  // (`convex/lib/search/limits.ts`). A slow browser can earn a search back
  // while it makes the first 10, so it searches again until it is refused.
  for (let i = 0; i < 10; i++) {
    await page.goto("/search?q=pig");
    await expect(status(page)).toHaveText("2 passages, keyword only");
  }
  const alert = results(page).getByRole("alert");
  await expect(async () => {
    await page.goto("/search?q=pig");
    await expect(alert).toContainText("Too many searches", { timeout: 1000 });
  }).toPass({ intervals: [0], timeout: 20_000 });
  await expect(alert).toContainText(/Wait [1-3] seconds?, then try again/);
  await expect(page.getByRole("searchbox")).toHaveValue("pig");
});

test("an empty search asks for a query", async ({ page }) => {
  await page.goto("/search");
  await expect(page.getByRole("heading", { name: "Search the Bible" })).toBeVisible();
});

test.describe("wide screens", () => {
  test.skip(({ isMobile }) => isMobile, "The reading pane is for wide screens");

  test("the pane shows the first result, then the chosen one", async ({ page }) => {
    await page.goto("/search?q=pig");
    const first = await results(page).getByRole("heading", { level: 3 }).first().textContent();
    await expect(rowLink(page, first!)).toHaveAttribute("aria-current", "true");
    await expect(pane(page).locator("mark").first()).toBeVisible();

    await rowLink(page, "Leviticus 11:7").click();
    await expect(page).toHaveURL(/[?&]p=LEV\.11\.7/);
    await expect(pane(page).getByRole("heading", { level: 2, name: "Leviticus 11" })).toBeVisible();
    await expect(pane(page)).toContainText("highlighted: Leviticus 11:7");
    await expect(pane(page).locator("mark").first()).toBeInViewport();
    await expect(rowLink(page, "Leviticus 11:7")).toHaveAttribute("aria-current", "true");

    await rowLink(page, "Deuteronomy 14:8").click();
    await expect(pane(page)).toContainText("highlighted: Deuteronomy 14:8");
    await page.goBack();
    await expect(pane(page)).toContainText("highlighted: Leviticus 11:7");
  });

  test("marks every verse of a reference", async ({ page }) => {
    await page.goto("/search?q=Acts%2010:9-16");
    await expect(pane(page).getByRole("heading", { level: 2, name: "Acts 10" })).toBeVisible();
    await expect(pane(page).locator("[id^=verse-]:has(mark)")).toHaveCount(8);
  });
});

test.describe("narrow screens", () => {
  test.skip(({ isMobile }) => !isMobile, "The reading panel is for narrow screens");

  test("a result opens in a panel that Escape and Back close", async ({ page }) => {
    await page.goto("/search?q=pig");
    await expect(pane(page)).toHaveCount(0);
    const read = results(page).getByRole("link", { name: "Read in context: Leviticus 11:7" });
    await read.click();
    const panel = page.getByRole("dialog", { name: "Leviticus 11" });
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(/[?&]read=1/);
    await expect(panel.locator("mark").first()).toBeInViewport();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(page).not.toHaveURL(/[?&]read=1/);
    await expect(read).toBeFocused();

    await read.click();
    await expect(panel).toBeVisible();
    await page.goBack();
    await expect(panel).toBeHidden();
  });
});

test("has no console errors, sideways scrolling or axe violations", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  for (const [path, ready] of [
    ["/search?q=pig", "2 passages, keyword only"],
    ["/search?q=Acts%2010:9-16", "1 passage, exact reference"],
    ["/search?q=unclean&b=PSA", "No passages found"],
    ["/search?q=Acts%2010:99", "That reference wasn’t found"],
  ] as const) {
    await page.goto(path);
    // The status line is empty, and hidden, when a reference is not found.
    await expect(results(page).getByText(ready).first()).toBeVisible();
    await expect(results(page)).toHaveAttribute("aria-busy", "false");
    expect((await axe(page).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect(errors).toEqual([]);
});

test("is not indexed", async ({ page }) => {
  await page.goto("/search?q=pig");
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).not.toHaveCount(0);
});
