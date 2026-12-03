import { expect, test } from "@playwright/test";

import { axe } from "./axe";

test("the home page loads without errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: "Ask a question. Read the passage." }),
  ).toBeVisible();
  // The featured passage is fetched on the server.
  await expect(page.getByText("Deuteronomy 14:8")).toBeVisible();
  expect(errors).toEqual([]);
});

test("the home page has no automated accessibility violations", async ({
  page,
}) => {
  await page.goto("/");
  expect((await axe(page).analyze()).violations).toEqual([]);
});

// Shows that a clean result above means the rules actually ran. It uses a static
// page: React can remove an element added to an app page while it is starting.
test("the accessibility check catches a missing image name", async ({
  page,
}) => {
  await page.setContent(
    '<html lang="en"><title>Probe</title><main><h1>Probe</h1><img></main></html>',
  );
  const ids = (await axe(page).analyze()).violations.map((v) => v.id);
  expect(ids).toEqual(["image-alt"]);
});

test("the page uses the interface font from this app", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).toHaveCSS(
    "font-family",
    /Schibsted Grotesk/,
  );
});

test("the page uses the Study Desk colors", async ({ page }) => {
  await page.goto("/");
  // The built CSS and the browser write colors in different formats, so paint
  // each one and compare pixels with the values in docs/design/foundation.md.
  const colors = await page.evaluate(() => {
    const context = document.createElement("canvas").getContext("2d")!;
    const pixel = (color: string) => {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
    };
    const root = getComputedStyle(document.documentElement);
    return {
      desk: pixel(getComputedStyle(document.body).backgroundColor),
      expectedDesk: pixel("oklch(0.965 0.006 250)"),
      primary: pixel(root.getPropertyValue("--primary")),
      expectedPrimary: pixel("oklch(0.3 0.085 262)"),
      black: pixel("#000"),
    };
  });
  const differenceFrom = (actual: number[], expected: number[]) =>
    Math.max(...actual.map((value, i) => Math.abs(value - expected[i])));
  // Guards against a canvas that ignores a color and keeps the previous one.
  expect(colors.expectedPrimary).not.toEqual(colors.black);
  expect(differenceFrom(colors.desk, colors.expectedDesk)).toBeLessThanOrEqual(1);
  expect(
    differenceFrom(colors.primary, colors.expectedPrimary),
  ).toBeLessThanOrEqual(1);
});

for (const path of [
  "/designs",
  "/designs/search",
  "/designs/bible/bsb/mark/7",
  "/designs/explore/MRK.7.19",
]) {
  test(`production leaves out ${path}`, async ({ request }) => {
    expect((await request.get(path)).status()).toBe(404);
  });
}
