/** Locators and checks shared by the reader's browser tests. */
import { expect, type Page } from "@playwright/test";

export const verse = (page: Page, n: number) => page.locator(`#verse-${n}`);

export const verseLink = (page: Page, n: number) =>
  page.getByRole("link", { name: `Verse ${n}, link`, exact: true });

export const bar = (page: Page) => page.getByRole("region", { name: "Selected verse" });

/** The targeted verse is highlighted and in view, below the pinned bar. */
export async function expectTarget(page: Page, n: number) {
  await expect(verse(page, n).locator("mark").first()).toBeVisible();
  await expect(verseLink(page, n)).toBeInViewport();
  const controls = page.getByRole("region", { name: "Chapter controls" });
  const top = (await verseLink(page, n).boundingBox())!.y;
  const pinned = (await controls.boundingBox())!;
  expect(top).toBeGreaterThanOrEqual(pinned.y + pinned.height);
}
