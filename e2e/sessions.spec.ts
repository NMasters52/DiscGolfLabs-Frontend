/**
 * The Sessions page (/app/sessions) — the full practice-session history across
 * both course-day rounds and standalone Putting Ladder sessions.
 *
 * Fixture-intercepted so these specs stay independent of the shared accounts'
 * history; core-flows.spec.ts and practice.spec.ts own the real-API persistence
 * proofs. Runs for both free and paid projects because any signed-in player
 * can record and view sessions.
 */
import { expect, test, type Page } from "@playwright/test";

import { openWithTheme, settle } from "./helpers";

const SESSIONS_PATH = "/app/sessions";
const DAY_1_PATH = "/app/courses/putting-course/learn/day/1";

// Dev-mode double-invoked effects can leave an intercepted check in flight
// at test end; ignore stragglers instead of failing the run.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

const SESSIONS_FIXTURE = [
  {
    id: "sessions-fixture-standalone",
    courseId: null,
    dayNumber: null,
    maxDistanceFt: 35,
    durationSeconds: 110,
    createdAt: "2026-10-09T09:00:00Z",
    overall: { made: 25, attempted: 30, percentage: 83.3 },
    distanceStats: {
      "10": { made: 5, attempted: 5, percentage: 100 },
      "15": { made: 4, attempted: 5, percentage: 80 },
    },
  },
  {
    id: "sessions-fixture-course",
    courseId: "course-1",
    dayNumber: 2,
    maxDistanceFt: 30,
    durationSeconds: 125,
    createdAt: "2026-10-08T09:00:00Z",
    overall: { made: 27, attempted: 30, percentage: 90 },
    distanceStats: {
      "20": { made: 4, attempted: 5, percentage: 80 },
      "10": { made: 5, attempted: 5, percentage: 100 },
    },
  },
];

function mockSessions(page: Page, sessions: typeof SESSIONS_FIXTURE) {
  return page.route("**/api/games/putting-ladder-v1/sessions*", (route) =>
    route.fulfill({ json: sessions }),
  );
}

test.describe("sessions page", () => {
  test("a failed sessions request shows an error and recovers after reload", async ({
    page,
  }) => {
    let failing = true;
    await page.route("**/api/games/putting-ladder-v1/sessions*", (route) =>
      failing
        ? route.fulfill({
            status: 503,
            json: { error: "Controlled QA outage" },
          })
        : route.fulfill({ json: SESSIONS_FIXTURE }),
    );
    await openWithTheme(page, SESSIONS_PATH, "light");
    await expect(page.getByRole("alert")).toContainText("Error:");
    failing = false;
    await page.reload();
    await expect(
      page.getByRole("list", { name: "Session history" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("lists mixed standalone and course history newest-first with total counter", async ({
    page,
  }) => {
    await mockSessions(page, SESSIONS_FIXTURE);
    await openWithTheme(page, SESSIONS_PATH, "light");

    await expect(
      page.getByRole("heading", { name: "Your practice sessions" }),
    ).toBeVisible();
    await expect(
      page.getByText("Total Sessions: 2", { exact: true }),
    ).toBeVisible();

    await expect(
      page.getByRole("link", { name: "Sessions" }).first(),
    ).toHaveAttribute("aria-current", "page");

    const history = page.getByRole("list", { name: "Session history" });
    await expect(history.getByRole("listitem")).toHaveCount(2);

    // Newest first: standalone Free Practice leads, followed by Day 2.
    await expect(
      history.getByRole("listitem").first().getByRole("heading", {
        name: "Free Practice",
      }),
    ).toBeVisible();
    await expect(history.getByText(/Overall:.*25\/30/)).toBeVisible();
    await expect(history.getByRole("heading", { name: "Day 2" })).toBeVisible();
    await expect(history.getByText(/Overall:.*27\/30/)).toBeVisible();
    await expect(history.getByText("10ft", { exact: true }).first()).toBeVisible();

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()?.width ?? 1280);
  });

  test("the day page's View all sessions link lands here", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "paid",
      "lesson day screens require enrollment",
    );
    await mockSessions(page, SESSIONS_FIXTURE);
    await openWithTheme(page, DAY_1_PATH, "light");

    await page.getByRole("link", { name: /View all sessions/i }).click();
    await expect(page).toHaveURL(SESSIONS_PATH);
    await expect(
      page.getByRole("heading", { name: "Your practice sessions" }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "Session history" })
        .getByRole("listitem"),
    ).toHaveCount(2);
  });

  test("an account with no sessions sees the empty state with a Practice link", async ({
    page,
  }) => {
    await mockSessions(page, []);
    await openWithTheme(page, SESSIONS_PATH, "light");
    await settle(page);

    await expect(
      page.getByText("No sessions yet. Play your first game!"),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Start a practice session/i }),
    ).toHaveAttribute("href", "/app/practice");
    await expect(
      page.getByRole("list", { name: "Session history" }),
    ).toHaveCount(0);
  });
});
