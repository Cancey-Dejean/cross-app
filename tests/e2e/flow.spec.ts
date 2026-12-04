// The whole path from a question to a passage's context and its other
// translations: search, read in context, compare, open the chapter, and come
// back to the same result. Reads the committed fixtures on a throwaway local
// backend with no embedding model, so text searches run keyword only. Every
// test also runs at 375px and in WebKit (see playwright.config.ts).
import { expect, test, type Page } from "@playwright/test";

const results = (page: Page) => page.getByRole("region", { name: "Search results" });
const status = (page: Page) => results(page).getByRole("status");
const action = (page: Page, name: string) => results(page).getByRole("link", { name, exact: true });

/** The open result's chapter: a pane on wide screens, a panel on narrow ones. */
const context = (page: Page, isMobile: boolean, chapter: string) =>
  isMobile
    ? page.getByRole("dialog", { name: chapter })
    : page.getByRole("article", { name: "Reading pane" });

/** Narrow screens cover the results with the panel; close it to reach them. */
async function closeContext(page: Page, isMobile: boolean, chapter: string) {
  if (!isMobile) return;
  await page.keyboard.press("Escape");
  await expect(context(page, isMobile, chapter)).toBeHidden();
}

test("search, read in context, compare, open the chapter and come back", async ({ page, isMobile }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("/");
  await page.getByRole("searchbox").fill("pig");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(status(page)).toHaveText("2 passages, keyword only");

  // Context: the whole chapter, with only the result's verse marked.
  await action(page, "Read in context: Deuteronomy 14:8").click();
  await expect(page).toHaveURL(/[?&]p=DEU\.14\.8(&|$)/);
  const chapter = context(page, isMobile, "Deuteronomy 14");
  await expect(chapter).toBeVisible();
  await expect(chapter).toContainText("highlighted: Deuteronomy 14:8");
  await expect(chapter.locator("[id^=verse-]:has(mark)")).toHaveCount(1);
  await expect(chapter.locator("#verse-8 mark")).toBeInViewport();
  await expect(chapter.locator("#verse-7")).toContainText("camel");
  await expect(chapter.locator("#verse-9")).toBeAttached();
  await closeContext(page, isMobile, "Deuteronomy 14");

  // Compare: the same canonical verse in every translation.
  await action(page, "Compare: Deuteronomy 14:8").click();
  await expect(page).toHaveURL(/\/compare\/deuteronomy\/14\?verses=8$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Compare Deuteronomy 14:8");
  await expect(page.getByRole("main").getByRole("status")).toHaveText("1 verse in BSB, WEB");

  // The chapter, from the comparison, at the compared verse.
  await page.getByRole("link", { name: "Open chapter" }).click();
  await expect(page).toHaveURL(/\/bible\/bsb\/deuteronomy\/14#verse-8$/);
  await expect(page.getByRole("heading", { level: 1, name: "Deuteronomy 14" })).toBeVisible();

  // Back twice: the same question and result, still the one open.
  await page.goBack();
  await expect(page).toHaveURL(/\/compare\/deuteronomy\/14\?verses=8$/);
  await page.goBack();
  // Wide screens keep `read=1` too; it only opens the panel on narrow ones.
  await expect(page).toHaveURL(/\/search\?q=pig&p=DEU\.14\.8(&read=1)?$/);
  await expect(page.getByRole("searchbox")).toHaveValue("pig");
  await expect(status(page)).toHaveText("2 passages, keyword only");
  await expect(
    results(page).getByRole("heading", { level: 3, name: "Deuteronomy 14:8" }).getByRole("link"),
  ).toHaveAttribute("aria-current", "true");
  if (!isMobile) {
    await expect(context(page, isMobile, "Deuteronomy 14")).toContainText("highlighted: Deuteronomy 14:8");
  }
  expect(errors).toEqual([]);
});

test("a verse one translation lacks is explained from search to comparison", async ({ page, isMobile }) => {
  await page.goto("/search?q=Mark%207:14-16");
  await expect(status(page)).toHaveText("1 passage, exact reference");

  // The BSB has no Mark 7:16, so the result is in the WEB, which has all three.
  await action(page, "Read in context: Mark 7:14–16").click();
  const chapter = context(page, isMobile, "Mark 7");
  await expect(chapter).toContainText("World English Bible · highlighted: Mark 7:14–16");
  await expect(chapter.locator("[id^=verse-]:has(mark)")).toHaveCount(3);
  await closeContext(page, isMobile, "Mark 7");

  await action(page, "Compare: Mark 7:14–16").click();
  await expect(page).toHaveURL(/\/compare\/mark\/7\?verses=14-16$/);
  await expect(page.locator("#verse-16")).toContainText("Mark 7:16 is not in the BSB");
  await expect(page.locator("#verse-16")).toContainText("If anyone has ears to hear");
});

test("works by keyboard from the question to the comparison", async ({ page, isMobile, browserName }) => {
  test.skip(isMobile, "Narrow screens are covered by the panel tests in search.spec.ts");
  // WebKit on macOS skips links on Tab unless Option is held, as Safari does.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  await page.goto("/");
  await page.getByRole("searchbox").focus();
  await page.keyboard.type("pig");
  await page.keyboard.press("Enter");
  await expect(status(page)).toHaveText("2 passages, keyword only");

  // The results page loads with focus on its body, which Playwright's WebKit
  // can't Tab out of, so the walk starts back in the search field.
  await page.getByRole("searchbox").focus();
  const read = action(page, "Read in context: Deuteronomy 14:8");
  for (let i = 0; i < 30 && !(await read.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press(tab);
  }
  await expect(read).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(context(page, false, "Deuteronomy 14")).toContainText("highlighted: Deuteronomy 14:8");
  await expect(read).toBeFocused();

  await page.keyboard.press(tab);
  await expect(action(page, "Open chapter: Deuteronomy 14:8")).toBeFocused();
  await page.keyboard.press(tab);
  await expect(action(page, "Compare: Deuteronomy 14:8")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/compare\/deuteronomy\/14\?verses=8$/);
});
