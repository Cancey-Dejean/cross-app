// What a visitor sees when something behind the page fails: the search route,
// the embedding provider, a Convex query or Convex's live connection. Each test
// changes the browser's traffic to the throwaway local backend; nothing here
// stops the backend itself. The provider's own failure, inside Convex, is
// covered by `tests/convex/search.test.ts` ("embedding-failed").
import { expect, test, type Page, type Route } from "@playwright/test";

import { axe } from "./axe";

const results = (page: Page) => page.getByRole("region", { name: "Search results" });
const status = (page: Page) => results(page).getByRole("status");
const question = (page: Page) => results(page).getByRole("heading", { level: 1 });

/** Presses a button from the keyboard, as someone without a mouse would. */
async function press(page: Page, name: string) {
  await page.getByRole("button", { name }).focus();
  await page.keyboard.press("Enter");
}

/** The search route's failures (`src/app/api/search/route.ts`), and a dropped connection. */
const FAILURES: [string, (route: Route) => Promise<void>][] = [
  ["fails in Convex", (route) => route.fulfill({ status: 502, json: { code: "failed" } })],
  ["passes its time limit", (route) => route.fulfill({ status: 504, json: { code: "timeout" } })],
  ["is not set up", (route) => route.fulfill({ status: 503, json: { code: "not-set-up" } })],
  ["answers with something other than JSON", (route) => route.fulfill({ status: 500, body: "<html>" })],
  ["cannot be reached", (route) => route.abort("connectionrefused")],
];

for (const [what, fail] of FAILURES) {
  test(`says so when the search route ${what}, and keeps the question`, async ({ page }) => {
    await page.route("**/api/search", fail);
    await page.goto("/search?q=pig");
    const alert = results(page).getByRole("alert");
    await expect(alert).toContainText("Search didn’t finish");
    await expect(alert).toContainText("Your question is still in the search field.");
    await expect(page.getByRole("searchbox")).toHaveValue("pig");
    // The status line is empty, and hidden, once the search has stopped.
    await expect(results(page).getByText("Searching…")).toHaveCount(0);
    await expect(results(page)).toHaveAttribute("aria-busy", "false");
    expect((await axe(page).analyze()).violations).toEqual([]);
  });
}

test("tries a failed search again from the keyboard, and focus follows", async ({ page }) => {
  let down = true;
  await page.route("**/api/search", (route) =>
    down ? route.fulfill({ status: 502, json: { code: "failed" } }) : route.fallback(),
  );
  await page.goto("/search?q=pig");
  await expect(results(page).getByRole("alert")).toContainText("Search didn’t finish");

  down = false;
  await press(page, "Try again");
  await expect(status(page)).toHaveText("2 passages, keyword only");
  await expect(results(page).getByRole("alert")).toHaveCount(0);
  // The button is gone: focus is on the question, just above the status line.
  await expect(question(page)).toBeFocused();
  await expect(question(page)).toHaveText("pig");
});

test("says when search by meaning is down, and drops the note once it is back", async ({ page }) => {
  // The local backend has no embedding model, so it answers keyword only, as
  // it would while the provider is down. Once "back", the same results come
  // as from both channels.
  let providerBack = false;
  await page.route("**/api/search", async (route) => {
    if (!providerBack) return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), mode: "hybrid" } });
  });
  await page.goto("/search?q=pig");
  await expect(status(page)).toHaveText("2 passages, keyword only");
  const note = results(page).getByRole("note");
  await expect(note).toContainText("Keyword matches only");
  await expect(note).toContainText("Search by meaning is unavailable");
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Still down: the note stays, and focus is not lost.
  await press(page, "Try again");
  await expect(status(page)).toHaveText("2 passages, keyword only");
  await expect(question(page)).toBeFocused();

  providerBack = true;
  await press(page, "Try again");
  await expect(status(page)).toHaveText("2 passages");
  await expect(note).toHaveCount(0);
  await expect(question(page)).toBeFocused();
  await expect(results(page).getByRole("heading", { level: 3, name: "Leviticus 11:7" })).toBeVisible();
});

test("a page whose data fails says so, and recovers on Try again", async ({ page }) => {
  // A chapter number Convex refuses makes the reading pane's query fail, as
  // any Convex error would (an outage or a used-up plan).
  let broken = true;
  await page.route("**/api/search", async (route) => {
    if (!broken) return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    for (const hit of body.results) hit.chapter.number = "x";
    await route.fulfill({ response, json: body });
  });
  // The chosen result is open on every screen: the pane, or the panel.
  await page.goto("/search?q=pig&p=LEV.11.7&read=1");

  const heading = page.getByRole("heading", { level: 1, name: "This page didn’t load" });
  await expect(heading).toBeVisible();
  await expect(heading).toBeFocused();
  await expect(page).toHaveTitle("Page didn’t load · Cross App");
  await expect(page.getByRole("main")).toContainText("Something went wrong on our side.");
  await expect(page.getByRole("link", { name: "Search the Bible" })).toHaveAttribute("href", "/");
  expect((await axe(page).analyze()).violations).toEqual([]);

  broken = false;
  await press(page, "Try again");
  // On narrow screens the panel, a modal dialog, hides the results from
  // screen readers, so look for the chapter rather than the status line.
  await expect(page.getByText("highlighted: Leviticus 11:7")).toBeVisible();
  await expect(heading).toHaveCount(0);
});

test("results still come while Convex's live connection is down", async ({ page }) => {
  // Search goes through `/api/search`, not the websocket; only the reading
  // pane and the cross-reference lists wait for the connection to come back.
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.routeWebSocket(/\/api\/[^/]+\/sync$/, (socket) => socket.close());
  await page.goto("/search?q=pig");
  await expect(status(page)).toHaveText("2 passages, keyword only");
  await expect(results(page).getByRole("heading", { level: 3, name: "Leviticus 11:7" })).toBeVisible();
  await expect(page.getByRole("searchbox")).toBeEditable();
  expect(errors).toEqual([]);
});
