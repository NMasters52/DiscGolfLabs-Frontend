/**
 * The My Stats dashboard (/app/my-stats) — lifetime putting overview, latest
 * session summary, weighted accuracy by distance, single-distance accuracy over
 * time SVG chart, and expandable session history.
 *
 * Fixture-intercepted so these specs stay independent of the shared accounts'
 * history; core-flows.spec.ts and practice.spec.ts own the real-API persistence
 * proofs. Runs for both free and paid projects because any signed-in player
 * can record and view stats.
 */
import { expect, test, type Page } from "@playwright/test";

import {
  THEMES,
  openMobileWithTheme,
  openWithTheme,
  settle,
} from "./helpers";

const MY_STATS_PATH = "/app/my-stats";
const DAY_1_PATH = "/app/courses/putting-course/learn/day/1";

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

const MY_STATS_FIXTURE = [
  {
    id: "stats-fixture-standalone",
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
    id: "stats-fixture-course",
    courseId: "course-1",
    dayNumber: 2,
    maxDistanceFt: 30,
    durationSeconds: 125,
    createdAt: "2026-10-08T09:00:00Z",
    overall: { made: 27, attempted: 30, percentage: 90 },
    distanceStats: {
      "20": { made: 4, attempted: 5, percentage: 80 },
      "10": { made: 3, attempted: 5, percentage: 60 },
    },
  },
];

function mockSessions(page: Page, sessions: typeof MY_STATS_FIXTURE) {
  return page.route("**/api/games/c1-step-back-v1/sessions*", (route) =>
    route.fulfill({ json: sessions }),
  );
}

test.describe("my stats page", () => {
  test("a failed sessions request shows an error card and recovers via Retry", async ({
    page,
  }) => {
    let failing = true;
    await page.route("**/api/games/c1-step-back-v1/sessions*", (route) =>
      failing
        ? route.fulfill({
            status: 503,
            json: { error: "Controlled QA outage" },
          })
        : route.fulfill({ json: MY_STATS_FIXTURE }),
    );
    await openWithTheme(page, MY_STATS_PATH, "light");

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Error:");

    failing = false;
    await alert.getByRole("button", { name: "Retry" }).click();

    await expect(
      page.getByRole("list", { name: "Session history" }),
    ).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  test("renders all 5 dashboard sections, filters trend distances, inspects points, and expands session history", async ({
    page,
  }) => {
    await mockSessions(page, MY_STATS_FIXTURE);
    await openWithTheme(page, MY_STATS_PATH, "light");

    await expect(
      page.getByRole("heading", { name: "My Stats", level: 1 }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "My Stats" }).first(),
    ).toHaveAttribute("aria-current", "page");

    // Section 1: Overview Bento Grid (52 made / 60 attempted = 86.7%, 2 sessions)
    const overview = page.locator('[data-slot="my-stats-overview"]');
    await expect(overview.locator('[data-slot="stat-total-putts"]')).toContainText("60");
    await expect(overview.locator('[data-slot="stat-total-putts"]')).toContainText("52 made · 8 missed");
    await expect(overview.locator('[data-slot="stat-overall-accuracy"]')).toContainText("86.7%");
    await expect(overview.locator('[data-slot="stat-total-sessions"]')).toContainText("2");
    await expect(overview.locator('[data-slot="stat-streak"]')).toContainText("Best: 2d");

    // Section 2: Latest Session Card (newest is Free Practice, 25/30 = 83.3%)
    const latest = page.locator('[data-slot="my-stats-latest-session"]');
    await expect(latest).toContainText("Free Practice");
    await expect(latest).toContainText("83.3%");
    await expect(latest).toContainText("30");
    await expect(latest).toContainText("25");
    await expect(latest).toContainText("5");
    await expect(latest).toContainText("35ft");

    // Section 3: Accuracy by Distance (10ft: 8/10 = 80%, 15ft: 4/5 = 80%, 20ft: 4/5 = 80%)
    const byDistance = page.locator('[data-slot="my-stats-accuracy-by-distance"]');
    await expect(byDistance.getByText("10ft", { exact: true })).toBeVisible();
    await expect(byDistance.getByText("8/10", { exact: true })).toBeVisible();
    await expect(byDistance.getByText("15ft", { exact: true })).toBeVisible();
    await expect(byDistance.getByText("20ft", { exact: true })).toBeVisible();

    // Section 4: Accuracy Over Time (default distance = 10ft with 2 sessions)
    const overTime = page.locator('[data-slot="my-stats-accuracy-over-time"]');
    await expect(overTime.getByRole("radio", { name: "10ft" })).toHaveAttribute(
      "data-state",
      "on",
    );
    const readout = overTime.locator('[data-slot="trend-readout"]');
    await expect(readout).toContainText("Latest");
    await expect(readout).toContainText("5/5");
    await expect(readout).toContainText("100%");

    // Click the earlier point (3/5, 60%) to inspect it
    await overTime
      .getByRole("button", { name: /at 10ft: 3 of 5, 60%/i })
      .click();
    await expect(readout).toContainText("Session 1 of 2");
    await expect(readout).toContainText("3/5");
    await expect(readout).toContainText("60%");

    // Switch to 15ft (only 1 session) -> explicit insufficient-data state
    await overTime.getByRole("radio", { name: "15ft" }).click();
    await expect(
      overTime.locator('[data-state="insufficient-data"]'),
    ).toContainText("Play at least 2 sessions at 15ft");

    // Section 5: Session History accordion (newest first)
    const history = page.getByRole("list", { name: "Session history" });
    await expect(history.getByRole("listitem")).toHaveCount(2);

    const firstRow = history.getByRole("listitem").first();
    await expect(firstRow.getByRole("heading", { name: /Free Practice/ })).toBeVisible();
    await expect(firstRow.getByText(/Overall:.*25\/30/)).toBeVisible();

    // Collapsed by default; expanding reveals per-distance progress bars
    const firstTrigger = firstRow.locator('[data-slot="accordion-trigger"]');
    await expect(firstTrigger).toHaveAttribute("aria-expanded", "false");
    await firstTrigger.click();
    await expect(firstTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(firstRow.getByText("Performance by Distance")).toBeVisible();
    await expect(firstRow.getByText("15ft", { exact: true })).toBeVisible();

    const secondRow = history.getByRole("listitem").nth(1);
    await expect(secondRow.getByRole("heading", { name: /Day 2/ })).toBeVisible();
    await expect(secondRow.getByText(/Overall:.*27\/30/)).toBeVisible();

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(page.viewportSize()?.width ?? 1280);
  });

  test("the day page's View my stats link lands here", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "paid",
      "lesson day screens require enrollment",
    );
    await mockSessions(page, MY_STATS_FIXTURE);
    await openWithTheme(page, DAY_1_PATH, "light");

    await page.getByRole("link", { name: /View my stats/i }).click();
    await expect(page).toHaveURL(MY_STATS_PATH);
    await expect(
      page.getByRole("heading", { name: "My Stats", level: 1 }),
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
    await openWithTheme(page, MY_STATS_PATH, "light");
    await settle(page);

    await expect(page.locator('[data-state="empty"]')).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Start a practice session/i }),
    ).toHaveAttribute("href", "/app/practice");
    await expect(
      page.getByRole("list", { name: "Session history" }),
    ).toHaveCount(0);
  });

  for (const theme of THEMES) {
    test(`fits a 320px mobile viewport with zero horizontal overflow in ${theme} mode`, async ({
      page,
    }) => {
      await mockSessions(page, MY_STATS_FIXTURE);
      await openMobileWithTheme(page, MY_STATS_PATH, theme, {
        width: 320,
        height: 568,
      });
      await settle(page);

      await expect(
        page.getByRole("heading", { name: "My Stats", level: 1 }),
      ).toBeVisible();

      // Expand the first session row to verify expanded progress bars also fit 320px
      const firstTrigger = page
        .getByRole("list", { name: "Session history" })
        .locator('[data-slot="accordion-trigger"]')
        .first();
      await firstTrigger.click();
      await expect(firstTrigger).toHaveAttribute("aria-expanded", "true");

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
    });
  }
});
