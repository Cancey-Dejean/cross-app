// Related passages from the committed cross-reference fixtures (Leviticus 11,
// Deuteronomy 14 and Mark 7) on a throwaway local backend. Text searches run
// keyword only. "pig" finds Leviticus 11:7 and Deuteronomy 14:8, and
// Deuteronomy 14:8 lists Leviticus 11:26–27.
import { expect, test, type Page } from "@playwright/test";

import { axe } from "./axe";

const results = (page: Page) => page.getByRole("region", { name: "Search results" });
const row = (page: Page, label: string) =>
  results(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("heading", { level: 3, name: label, exact: true }) });
const toggle = (page: Page, label: string) =>
  results(page).getByRole("button", { name: `Cross-references: ${label}`, exact: true });
const list = (page: Page, label: string) =>
  results(page).getByRole("region", { name: `Cross-references of ${label}` });
const pane = (page: Page) => page.getByRole("article", { name: "Reading pane" });

async function expectCredit(scope: ReturnType<Page["getByRole"]>) {
  await expect(scope.getByRole("link", { name: "Bible Cross References" })).toHaveAttribute(
    "href",
    "https://www.openbible.info/labs/cross-references/",
  );
  await expect(scope.getByRole("link", { name: "CC BY 4.0" })).toHaveAttribute(
    "href",
    "https://creativecommons.org/licenses/by/4.0/",
  );
  await expect(scope).toContainText(
    "Cross-references: Bible Cross References by OpenBible.info, CC BY 4.0. Changes were made to the data to fit the Free Use Bible API format. Retrieved through the Free Use Bible API on November 29, 2026.",
  );
}

test("lists a result's cross-references, with the credit, when asked", async ({ page }) => {
  await page.goto("/search?q=pig");
  const button = toggle(page, "Deuteronomy 14:8");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(list(page, "Deuteronomy 14:8")).toHaveCount(0);

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  const references = list(page, "Deuteronomy 14:8");
  await expect(references.getByRole("link", { name: "Leviticus 11:26–27" })).toHaveAttribute(
    "href",
    "/bible/bsb/leviticus/11#verse-26",
  );
  await expect(references).toContainText("In OpenBible.info’s order.");
  await expectCredit(references);
  // Opening the list does not open the result.
  await expect(page).not.toHaveURL(/[?&]p=/);

  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(references).toHaveCount(0);
});

test("opens and closes the list from the keyboard", async ({ page }) => {
  await page.goto("/search?q=pig");
  const button = toggle(page, "Leviticus 11:7");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(list(page, "Leviticus 11:7").getByRole("link", { name: "Deuteronomy 14:8" })).toBeVisible();
  await page.keyboard.press("Space");
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(button).toBeFocused();
});

test("adds linked passages apart from the results, naming where each came from", async ({
  page,
  isMobile,
}) => {
  await page.goto("/search?q=pig");
  await expect(results(page).getByRole("status")).toHaveText("2 passages, keyword only");
  const group = results(page).getByRole("heading", { level: 2, name: "Linked by cross-reference" });
  await expect(group).toBeVisible();

  const linked = row(page, "Leviticus 11:26–27");
  await expect(linked).toContainText("Cross-reference of Deuteronomy 14:8 · BSB");
  // One hop only: a linked passage does not offer its own cross-references.
  await expect(toggle(page, "Leviticus 11:26–27")).toHaveCount(0);
  const heading = page.getByRole("heading", { level: 2, name: "Linked by cross-reference" });
  await expectCredit(results(page).locator("div", { has: heading }).first());

  await linked.getByRole("heading", { level: 3 }).getByRole("link").click();
  await expect(page).toHaveURL(/[?&]p=xref%3ALEV\.11\.26-LEV\.11\.27/);
  if (isMobile) {
    await expect(page.getByRole("dialog", { name: "Leviticus 11" })).toBeVisible();
  } else {
    await expect(pane(page)).toContainText("highlighted: Leviticus 11:26–27");
  }
});

test("adds nothing to an exact reference, and lists only short passages", async ({ page }) => {
  await page.goto("/search?q=Mark%207:1-11");
  await expect(results(page).getByRole("status")).toHaveText("1 passage, exact reference");
  await expect(results(page).getByRole("heading", { name: "Linked by cross-reference" })).toHaveCount(0);
  await toggle(page, "Mark 7:1–11").click();
  await expect(list(page, "Mark 7:1–11")).toHaveText(
    "Cross-references are listed for passages of up to 10 verses.",
  );
});

test("has no console errors, sideways scrolling or axe violations with a list open", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("/search?q=pig");
  await toggle(page, "Deuteronomy 14:8").click();
  await expect(list(page, "Deuteronomy 14:8").getByRole("link").first()).toBeVisible();
  await expect(results(page)).toHaveAttribute("aria-busy", "false");
  expect((await axe(page).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
