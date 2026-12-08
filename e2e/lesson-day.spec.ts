/**
 * The reorganized lesson day page (course → learn → day).
 *
 * Companion to the lesson redesign: the page is a three-card composition
 * (lesson header, practice, progress) in the CourseHomeView design
 * language, with day chips for in-page navigation and a completion control
 * that mirrors the API's exact-match guard — only the current day can
 * complete, done days grey out and offer the next day. Full session
 * history lives on the Sessions page; the progress card shows the
 * latest-session snapshot and links there.
 *
 * Everything here runs on the paid project only: the learn layout gates on
 * enrollment, and the paid account holds the enrolled state (mirroring
 * courses-flow.spec.ts and core-flows.spec.ts). Enrollment and session
 * reads are intercepted so the shared paid account's progress is untouched.
 */
import { expect, test, type Page } from "@playwright/test";

import { openWithTheme, settle } from "./helpers";

const DAY_1_PATH = "/app/courses/putting-course/learn/day/1";
const DAY_2_PATH = "/app/courses/putting-course/learn/day/2";
const DAY_5_PATH = "/app/courses/putting-course/learn/day/5";

/** All learn routes authorize enrollment, so paid is the project here. */
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "paid", "the learn layout is enrolled");
});

// Dev-mode double-invoked effects can leave an extra intercepted check in
// flight at test end; ignore those stragglers instead of failing the run.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

const SESSION_FIXTURE = [
  {
    id: "lesson-day-fixture",
    dayNumber: 1,
    maxDistanceFt: 35,
    durationSeconds: 60,
    createdAt: "2026-10-07T12:00:00Z",
    overall: { made: 30, attempted: 30, percentage: 100 },
    distanceStats: Object.fromEntries(
      [10, 15, 20, 25, 30, 35].map((distance) => [
        distance,
        { made: 5, attempted: 5, percentage: 100 },
      ]),
    ),
  },
];

/**
 * Pin the enrollment the redirect gate and day chips read, so tests are
 * independent of the shared paid account's live progress (same control as
 * the future-day redirect spec).
 */
async function pinEnrollment(
  page: Page,
  currentDay: () => number,
  totalDays = 5,
) {
  await page.route("**/api/enrollments/check/*", async (route) => {
    const response = await route.fetch();
    const enrollment = (await response.json()) as {
      enrolled: boolean;
      currentDay: number;
      totalDays: number;
    };
    expect(enrollment.enrolled).toBe(true);
    await route.fulfill({
      response,
      json: { ...enrollment, currentDay: currentDay(), totalDays },
    });
  });
}

function mockSessions(page: Page) {
  return page.route("**/api/games/putting-course/sessions?*", (route) =>
    route.fulfill({ json: SESSION_FIXTURE }),
  );
}

test.describe("lesson day composition", () => {
  test("day 1 renders cardless header, ordered 7-section flow, video, transcript, progress, practice, and completion", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");

    // Contract: cardless h1 "Day 1: …" with no enclosing shadcn Card, no
    // decorative bottom dash, highlighted "In Progress" pill, and generous
    // spacing above the video.
    const header = page.locator('[data-state="lesson-header"]');
    await expect(header).toBeVisible();
    await expect(header.locator('div[aria-hidden="true"]')).toHaveCount(0);
    const headerStatus = header.locator('[data-slot="lesson-status"]');
    await expect(headerStatus).toBeVisible();
    await expect(headerStatus).toHaveAttribute("data-status", "in-progress");
    await expect(headerStatus).toHaveText("In Progress");
    const inProgressBg = await headerStatus.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(inProgressBg).not.toBe("rgba(0, 0, 0, 0)");
    await expect(
      page.getByRole("heading", { name: /^Day 1:/ }),
    ).toBeVisible();
    const headerCardStatus = await header.evaluate((el) => ({
      hasCardSlot: el.getAttribute("data-slot") === "card",
      hasCardAncestor: Boolean(el.closest('[data-slot="card"]')),
      hasCardDescendant: Boolean(el.querySelector('[data-slot="card"]')),
    }));
    expect(headerCardStatus).toEqual({
      hasCardSlot: false,
      hasCardAncestor: false,
      hasCardDescendant: false,
    });
    await expect(page.locator('[aria-label="Lesson workflow"]')).toHaveCount(0);

    const headerBox = await header.boundingBox();
    const videoBox = await page.locator('[data-state="lesson-video"]').boundingBox();
    expect(headerBox).not.toBeNull();
    expect(videoBox).not.toBeNull();
    expect(videoBox!.y - (headerBox!.y + headerBox!.height)).toBeGreaterThanOrEqual(56);

    // Exact 1 -> 7 vertical section order.
    const orderedStates = [
      "lesson-header",
      "lesson-video",
      "lesson-description",
      "lesson-transcript",
      "lesson-practice",
      "lesson-progress",
      "lesson-completion",
    ] as const;
    const tops: number[] = [];
    for (const state of orderedStates) {
      const section = page.locator(`[data-state="${state}"]`);
      await expect(section).toBeVisible();
      const box = await section.boundingBox();
      expect(box).not.toBeNull();
      tops.push(box!.y);
    }
    for (let i = 1; i < tops.length; i++) {
      expect(tops[i]).toBeGreaterThan(tops[i - 1]);
    }

    // Video & description: summary copy without duplicate duration; duration stays in video frame.
    const description = page.locator('[data-state="lesson-description"]');
    await expect(description).not.toBeEmpty();
    await expect(description).not.toContainText("06:45");
    await expect(page.locator('[data-state="lesson-video"]')).toContainText("06:45");
    await expect(page.getByText(/^Step [1-4] ·/)).toHaveCount(0);

    // Transcript: expandable accordion with clickable timestamp seek.
    const transcript = page.locator('[data-state="lesson-transcript"]');
    const transcriptTrigger = transcript.locator('[data-slot="accordion-trigger"]');
    await expect(transcriptTrigger).toHaveAttribute("aria-expanded", "false");
    await transcriptTrigger.click();
    await expect(transcriptTrigger).toHaveAttribute("aria-expanded", "true");
    const timestampBtn = transcript.getByRole("button", { name: "01:58" });
    await expect(timestampBtn).toBeVisible();
    await timestampBtn.click();
    await expect(page.locator('[data-state="lesson-video"]')).toHaveAttribute(
      "data-current-time",
      "118",
    );
    await expect(
      transcript.locator('[data-active="true"]').getByRole("button", { name: "01:58" }),
    ).toBeVisible();

    // Sidebar day navigation: day 1 is the current step; the rest are locked.
    const navDays = page.locator('[data-state="nav-days"]');
    await expect(navDays).toBeVisible();
    await expect(
      navDays.locator('[aria-current="page"]'),
    ).toHaveText("Day 1");
    await expect(navDays.locator('[data-state="locked"]')).toHaveCount(4);
    await expect(navDays.locator('[data-state="completed"]')).toHaveCount(0);
    await expect(navDays.locator('[data-state="current"] svg.lucide-circle-dashed')).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Complete Day", exact: true }),
    ).toBeEnabled();

    // Practice section: the ladder game with its make/miss controls.
    await expect(
      page.getByRole("heading", { name: "Putting ladder" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Make/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Miss/ })).toBeVisible();
    await expect(
      page.getByText("Current Distance:", { exact: true }),
    ).toBeVisible();

    // Progress report: completed days, current day + %, four-state indicators, Last Session strip + Next Focus, sessions link.
    const progressSection = page.locator('[data-state="lesson-progress"]');
    await expect(
      page.getByRole("heading", { name: "Progress Report" }),
    ).toBeVisible();
    await expect(progressSection).toContainText(/0\s*(\/|of)\s*5/);
    await expect(progressSection.getByText(/Current day: Day 1/)).toHaveText("Current day: Day 1 · 0%");
    const indicators = progressSection.locator('[data-slot="day-indicators"] li');
    await expect(indicators).toHaveCount(5);
    await expect(indicators.nth(0)).toHaveAttribute("data-status", "in-progress");
    await expect(indicators.nth(0)).toHaveAttribute("aria-label", "Day 1: In Progress, practice recorded");
    await expect(indicators.nth(0).locator('span[data-slot="indicator-label"]')).toHaveText("Day 1");
    await expect(indicators.nth(1)).toHaveAttribute("data-status", "not-started");
    await expect(indicators.nth(1)).toHaveAttribute("aria-label", "Day 2: Not Started");
    await expect(indicators.nth(1).locator('span[data-slot="indicator-label"]')).toHaveText("Day 2");
    const legendItems = progressSection.locator('[data-slot="day-indicators-legend"] li');
    await expect(legendItems).toHaveText([
      "✓ Completed with Practice",
      "Lesson Completed",
      "In Progress",
      "Not Started",
    ]);
    const latestSession = progressSection.locator('[data-state="latest-session"]');
    await expect(latestSession.getByText("Last Session")).toBeVisible();
    await expect(latestSession.getByText("Day 1", { exact: true })).toBeVisible();
    await expect(latestSession.getByText(/Overall:.*30\/30/)).toBeVisible();
    for (const distance of ["10ft", "15ft", "20ft", "25ft", "30ft", "35ft"]) {
      await expect(latestSession.getByText(distance, { exact: true })).toBeVisible();
    }
    const nextFocus = latestSession.locator('[data-slot="next-focus"]');
    await expect(nextFocus).toContainText("Keep pushing 35ft");
    await expect(nextFocus).toContainText("100%");
    await expect(nextFocus).toContainText("5/5 last round");
    await expect(page.locator('[data-slot="prototype-switcher"]')).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /View all sessions/i }),
    ).toHaveAttribute("href", "/app/sessions");

    // The full session history (and its counter) moved off this page.
    await expect(page.getByText(/Total Sessions/)).toHaveCount(0);
  });

  test("final completed day renders Finish Course CTA and navigates back to course home", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 6);
    await mockSessions(page);
    await openWithTheme(page, DAY_5_PATH, "light");

    await expect(
      page.getByRole("heading", { name: /^Day 5:/ }),
    ).toBeVisible();
    const headerStatus = page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]');
    await expect(headerStatus).toBeVisible();
    await expect(headerStatus).toHaveAttribute("data-status", "lesson-completed");
    await expect(headerStatus).toHaveText("Lesson Completed");
    const completedBg = await headerStatus.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(completedBg).not.toBe("rgba(0, 0, 0, 0)");
    await expect(page.getByRole("button", { name: "Completed ✓" })).toBeDisabled();
    const finishLink = page.getByRole("link", { name: "Finish Course", exact: true });
    await expect(finishLink).toHaveAttribute("href", "/app/courses/putting-course");
    await finishLink.click();
    await expect(page).toHaveURL(/\/app\/courses\/putting-course$/);
  });
});

test.describe("complete day", () => {
  test("switching lesson days resets practice for sidebar and Continue navigation", async ({ page }) => {
    await pinEnrollment(page, () => 6);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");
    for (let putt = 0; putt < 7; putt++) {
      await page.getByRole("button", { name: /Make/ }).click();
    }
    await expect(page.getByTestId("current-distance-value")).toHaveText("15ft");
    await expect(page.getByTestId("putts-remaining-value")).toHaveText("3");
    await page.locator('[data-state="nav-days"]').getByRole("link", { name: "Day 2 (completed)", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/2$/);
    await expect(page.getByTestId("current-distance-value")).toHaveText("10ft");
    await expect(page.getByTestId("putts-remaining-value")).toHaveText("5");
    await page.goBack();
    await expect(page).toHaveURL(/\/day\/1$/);
    await expect(page.getByTestId("putts-remaining-value")).toHaveText("5");
    await page.getByRole("button", { name: /Make/ }).click();
    await page.getByRole("link", { name: "Continue to Day 2", exact: true }).click();
    await expect(page.getByTestId("putts-remaining-value")).toHaveText("5");

    // Capture the save without changing the shared development account.
    const saves: { dayNumber: number; totalPutts: number; madeByDistance: Record<string, { made: number; attempted: number }> }[] = [];
    await page.route("**/api/games/putting-course/session", route => {
      saves.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: "day-switch-regression" } });
    });
    page.on("dialog", dialog => dialog.accept());
    for (let putt = 0; putt < 30; putt++) {
      await page.getByRole("button", { name: /Make/ }).click();
    }
    await expect.poll(() => saves.length).toBe(1);
    expect(saves[0].dayNumber).toBe(2);
    expect(saves[0].totalPutts).toBe(30);
    expect(Object.values(saves[0].madeByDistance)).toEqual(
      Array.from({ length: 6 }, () => ({ made: 5, attempted: 5 })),
    );
  });

  test("completing the current day greys out the control and offers the next day", async ({
    page,
  }) => {
    // useCompleteDay → PATCH /api/{courseId}/complete-day with { day }.
    // Intercepted so the shared paid account's progress is untouched; the
    // enrollment check flips to currentDay 2 only after the PATCH lands,
    // which is exactly what the real invalidation refetch would see.
    const completions: { day: number; method: string }[] = [];
    await page.route("**/api/*/complete-day", async (route) => {
      const request = route.request();
      completions.push({
        day: (JSON.parse(request.postData() ?? "{}") as { day?: number }).day ?? -1,
        method: request.method(),
      });
      await route.fulfill({ status: 200, json: { ok: true } });
    });
    await pinEnrollment(page, () => (completions.length > 0 ? 2 : 1));
    await mockSessions(page);

    await openWithTheme(page, DAY_1_PATH, "light");

    const headerStatus = page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]');
    await expect(headerStatus).toHaveAttribute("data-status", "in-progress");
    await expect(headerStatus).toHaveText("In Progress");
    const initialStatusBg = await headerStatus.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );

    const completeButton = page.getByRole("button", {
      name: "Complete Day",
      exact: true,
    });
    await expect(completeButton).toBeEnabled();
    await completeButton.click();

    await expect
      .poll(() => completions, { message: "completion request recorded" })
      .toHaveLength(1);
    expect(completions[0]).toEqual({ day: 1, method: "PATCH" });

    // Done days grey out instead of staying clickable, and the forward CTA
    // appears. No error alert renders. Day 1 had practice recorded so it
    // upgrades from In Progress to Completed with Practice (gradient).
    await expect(headerStatus).toHaveAttribute("data-status", "completed-with-practice");
    await expect(headerStatus).toHaveText("Completed with Practice");
    const completedStatusStyle = await headerStatus.evaluate((el) => {
      const style = getComputedStyle(el);
      return { bg: style.backgroundColor, bgImage: style.backgroundImage };
    });
    expect(completedStatusStyle.bgImage).toContain("linear-gradient");
    expect(completedStatusStyle.bg).not.toBe(initialStatusBg);
    const indicators = page.locator('[data-slot="day-indicators"] li');
    await expect(indicators.nth(0)).toHaveAttribute("data-status", "completed-with-practice");
    await expect(indicators.nth(1)).toHaveAttribute("data-status", "in-progress");
    await expect(
      page.getByRole("button", { name: "Completed ✓" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Complete Day", exact: true }),
    ).toHaveCount(0);
    const continueLink = page.getByRole("link", { name: "Continue to Day 2" });
    await expect(continueLink).toBeVisible();
    await expect(continueLink).toHaveAttribute("href", DAY_2_PATH);
    await expect(page.locator('[data-state="completeError"]')).toHaveCount(0);

    // The sidebar's day list flips with the enrollment: day 1 ✓, day 2 current.
    const navDays = page.locator('[data-state="nav-days"]');
    await expect(navDays.locator('[data-state="completed"]')).toContainText("Day 1");
    await expect(navDays.locator('[data-state="completed"] svg.lucide-check')).toBeVisible();
    await expect(navDays.locator('[data-state="current"] svg.lucide-circle-dashed')).toBeVisible();
    await expect(
      navDays.locator('[data-state="current"]'),
    ).toHaveText("Day 2");
  });

  test("Complete Day and Make operate from the keyboard", async ({ page }) => {
    // Same interception as above: the Enter keypress must reach the same
    // mutation a click would.
    const completions: unknown[] = [];
    await page.route("**/api/*/complete-day", async (route) => {
      completions.push(route.request().postData());
      await route.fulfill({ status: 200, json: { ok: true } });
    });
    await pinEnrollment(page, () => 1);
    await mockSessions(page);

    await openWithTheme(page, DAY_1_PATH, "light");

    const completeButton = page.getByRole("button", {
      name: "Complete Day",
      exact: true,
    });
    await completeButton.focus();
    await expect(completeButton).toBeFocused();
    await page.keyboard.press("Enter");
    await expect
      .poll(() => completions, { message: "keyboard-activated completion" })
      .toHaveLength(1);

    // One Make from the keyboard consumes a putt (5 → 4), proving the game
    // control is keyboard-activatable without finishing the round.
    const makeButton = page.getByRole("button", { name: /Make/ });
    await makeButton.focus();
    await expect(makeButton).toBeFocused();
    await page.keyboard.press("Space");
    await expect(page.getByTestId("putts-remaining-value")).toHaveText("4");
  });
});

test.describe("finished course", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`day row styles render rounded hover and selected states in ${theme}`, async ({ page }, testInfo) => {
      await pinEnrollment(page, () => 3);
      await mockSessions(page);
      await openWithTheme(page, DAY_1_PATH, theme);
      const nav = page.locator('[data-state="nav-days"]');
      const selected = nav.locator('[aria-current="page"]');
      const unlocked = nav.locator('[data-state="current"]');
      const locked = nav.locator('[data-state="locked"]').first();
      const styles = async (row: typeof selected) => row.evaluate((el) => {
        const style = getComputedStyle(el);
        return { radius: style.borderRadius, background: style.backgroundColor, cursor: style.cursor,
          width: el.getBoundingClientRect().width, parentWidth: el.parentElement!.getBoundingClientRect().width };
      });
      const activeStyle = await styles(selected);
      expect(parseFloat(activeStyle.radius)).toBeGreaterThanOrEqual(8);
      expect(activeStyle.background).not.toBe("rgba(0, 0, 0, 0)");
      expect(activeStyle.width).toBeCloseTo(activeStyle.parentWidth, 0);
      const resting = await styles(unlocked);
      await unlocked.hover();
      await expect.poll(async () => (await styles(unlocked)).background).not.toBe(resting.background);
      expect(parseFloat((await styles(unlocked)).radius)).toBeGreaterThanOrEqual(8);
      const lockedRest = await styles(locked);
      await locked.hover();
      await expect.poll(async () => (await styles(locked)).background).not.toBe(lockedRest.background);
      expect((await styles(locked)).cursor).toBe("not-allowed");
      expect(parseFloat((await styles(locked)).radius)).toBeGreaterThanOrEqual(8);
      await selected.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(selected).toBeFocused();
      expect(await selected.evaluate(el => getComputedStyle(el).boxShadow)).not.toBe("none");
      await testInfo.attach("row-styles", { body: JSON.stringify({ activeStyle, unlocked: await styles(unlocked), locked: await styles(locked) }), contentType: "application/json" });
      await page.screenshot({ path: testInfo.outputPath(`sidebar-${theme}-full.png`), fullPage: true });
      await nav.screenshot({ path: testInfo.outputPath(`sidebar-${theme}-rows.png`) });
      await page.goto("/app/courses/putting-course");
      const courseRow = page.locator('a[data-status="completed"]').first();
      await courseRow.hover();
      expect(parseFloat((await styles(courseRow)).radius)).toBeGreaterThanOrEqual(8);
      await courseRow.screenshot({ path: testInfo.outputPath(`course-row-${theme}.png`) });
    });
  }

  test("the viewed day stays selected while reviewing a completed course", async ({ page }) => {
    await pinEnrollment(page, () => 6);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");
    const nav = page.locator('[data-state="nav-days"]');
    await expect(nav.locator('[aria-current="page"]')).toContainText("Day 1");
    await nav.getByRole("link", { name: "Day 3 (completed)", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/3$/);
    await expect(nav.locator('[aria-current="page"]')).toHaveCount(1);
    await expect(nav.locator('[aria-current="page"]')).toContainText("Day 3");
    await page.reload();
    await expect(nav.locator('[aria-current="page"]')).toContainText("Day 3");
    await page.goBack();
    await expect(nav.locator('[aria-current="page"]')).toContainText("Day 1");
  });

  test("review selection is separate from progress and locked days stay inert", async ({ page }) => {
    await pinEnrollment(page, () => 3);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");
    const nav = page.locator('[data-state="nav-days"]');
    await expect(nav.locator('[aria-current="page"]')).toContainText("Day 1");
    await expect(nav.locator('[data-state="current"]')).toContainText("Day 3");
    await expect(nav.locator('[data-state="completed"]')).toHaveCount(2);
    const locked = nav.locator('[data-state="locked"]');
    await expect(locked).toHaveCount(2);
    await expect(locked.first()).toHaveAttribute("aria-disabled", "true");
    await expect(locked.first()).not.toHaveAttribute("href");
    await expect(locked.first().locator('svg.lucide-lock')).toBeVisible();
    await locked.first().click();
    await expect(page).toHaveURL(/\/day\/1$/);
    await page.goto("/app/courses/putting-course/learn/day/5");
    await expect(page).toHaveURL(/\/day\/3$/);
    await expect(nav.locator('[aria-current="page"]')).toContainText("Day 3");
  });

  test("a finished account re-opens day 1 for review without a Complete Day control", async ({
    page,
  }) => {
    // Regression pin for the reported bug: an enrollment past the last day
    // (currentDay > totalDays) could open every day but Complete Day always
    // 400'd. Now done days grey out and every chip stays reviewable.
    await pinEnrollment(page, () => 9);
    await mockSessions(page);

    await openWithTheme(page, DAY_1_PATH, "light");

    await expect(
      page.getByRole("heading", { name: /^Day 1:/ }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Completed ✓" })).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Complete Day", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "Continue to Day 2" }),
    ).toBeVisible();
    await expect(page.locator('[data-state="completeError"]')).toHaveCount(0);

    const navDays = page.locator('[data-state="nav-days"]');
    await expect(navDays.locator('[data-state="completed"]')).toHaveCount(5);
    await expect(navDays.locator('[data-state="locked"]')).toHaveCount(0);
  });
});

test.describe("future-day redirect", () => {
  test("a locked day redirects to the current day's URL", async ({ page }) => {
    // Pin the enrollment at day 1 so day 5 is locked regardless of the
    // shared account's live progress (same control as feature-61).
    await pinEnrollment(page, () => 1);

    await page.goto("/app/courses/putting-course/learn/day/5");
    await settle(page);

    await expect(page).toHaveURL(/\/app\/courses\/putting-course\/learn\/day\/1$/);
    await expect(
      page.getByRole("heading", { name: /^Day 1:/ }),
    ).toBeVisible();
  });
});

test.describe("compact viewports (intercepted fixture)", () => {
  // Layout-only fixtures, labeled as interception: the fit regression must
  // not depend on the shared account's session history (core-flows owns the
  // persistence proof against the real API).
  async function openWithFixture(page: Page, width: number) {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await page.setViewportSize({ width, height: 700 });
    await page.goto(DAY_1_PATH);
    await expect(
      page.getByRole("heading", { name: "Progress Report" }),
    ).toBeVisible();
  }

  for (const width of [320, 390]) {
    test(`lesson day fits a ${width}px viewport with the progress summary rendered`, async ({
      page,
    }) => {
      await openWithFixture(page, width);

      await expect(page.getByText("Last Session")).toBeVisible();
      await expect(page.getByText(/Overall:.*30\/30/)).toBeVisible();
      await expect(
        page.getByRole("link", { name: /View all sessions/i }),
      ).toBeVisible();

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
    });
  }
});

test.describe("lesson-scoped scorecard, indicators, and saved feedback", () => {
  async function completeLadderRound(
    page: Page,
    pattern: readonly ("make" | "miss")[] = ["make", "make", "make", "make", "make"],
  ) {
    // Putting Ladder only completes after clearing all 6 stations (10ft..35ft) with >= 3/5 makes.
    const makeBtn = page.getByRole("button", { name: /Make/ });
    const missBtn = page.getByRole("button", { name: /Miss/ });
    for (let station = 0; station < 6; station++) {
      for (const action of pattern) {
        await (action === "make" ? makeBtn : missBtn).click();
      }
    }
  }

  function makeSession(
    id: string,
    dayNumber: number | null,
    madeByDist: Record<number, number>,
    createdAt: string,
    extra: Record<string, unknown> = {},
  ) {
    let made = 0;
    let attempted = 0;
    const distanceStats: Record<string, { made: number; attempted: number; percentage: number }> = {};
    for (const [dist, m] of Object.entries(madeByDist)) {
      made += m;
      attempted += 5;
      distanceStats[dist] = {
        made: m,
        attempted: 5,
        percentage: Number(((m / 5) * 100).toFixed(1)),
      };
    }
    return {
      id,
      dayNumber,
      maxDistanceFt: Math.max(...Object.keys(madeByDist).map(Number)),
      durationSeconds: 90,
      createdAt,
      overall: {
        made,
        attempted,
        percentage: attempted > 0 ? Number(((made / attempted) * 100).toFixed(1)) : 0,
      },
      distanceStats,
      ...extra,
    };
  }

  test("scopes scorecard to current lesson, excludes independent/other-course sessions, and shows empty state when unpracticed", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 4);
    const sessions = [
      makeSession("day1-old", 1, { 10: 5, 15: 3, 20: 2 }, "2026-11-01T10:00:00Z"),
      makeSession("day1-new", 1, { 10: 5, 15: 4, 20: 4, 25: 2, 30: 2, 35: 1 }, "2026-11-02T10:00:00Z"),
      makeSession("day2-only", 2, { 10: 5, 15: 5, 20: 5, 25: 4, 30: 3, 35: 3 }, "2026-11-03T10:00:00Z"),
      makeSession("independent", null, { 10: 5, 15: 5, 20: 5, 25: 5, 30: 5, 35: 5 }, "2026-11-05T10:00:00Z"),
      makeSession("other-course", 1, { 10: 5, 15: 5, 20: 5, 25: 5, 30: 5, 35: 5 }, "2026-11-06T10:00:00Z", {
        courseId: "other-course-id",
      }),
    ];
    await page.route("**/api/games/putting-course/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );

    await openWithTheme(page, DAY_1_PATH, "light");
    const progress = page.locator('[data-state="lesson-progress"]');
    await expect(progress.locator('[data-state="latest-session"]')).toContainText("18/30(60%)");
    await expect(progress.locator('[data-slot="next-focus"]')).toContainText("Work on 25ft");

    // Navigate to Day 2 -> Day 2's latest session replaces Day 1's stats.
    await page.locator('[data-state="nav-days"]').getByRole("link", { name: "Day 2 (completed)", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/2$/);
    await expect(progress.locator('[data-state="latest-session"]')).toContainText("25/30(83.3%)");
    await expect(progress.locator('[data-state="latest-session"]')).toContainText("Day 2");

    // Navigate to Day 3 -> unpracticed lesson shows scoped empty state.
    await page.locator('[data-state="nav-days"]').getByRole("link", { name: "Day 3 (completed)", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/3$/);
    const empty = progress.locator('[data-state="empty"]');
    await expect(empty).toBeVisible();
    await expect(empty).toContainText("Day 3");
    await expect(progress.locator('[data-state="latest-session"]')).toHaveCount(0);
  });

  test("completing a lesson without practicing renders blue Lesson Completed and advances next day to In Progress", async ({
    page,
  }) => {
    let completed = false;
    await page.route("**/api/*/complete-day", async (route) => {
      completed = true;
      await route.fulfill({ status: 200, json: { ok: true } });
    });
    await pinEnrollment(page, () => (completed ? 2 : 1));
    await page.route("**/api/games/putting-course/sessions?*", (route) =>
      route.fulfill({ json: [] }),
    );

    await openWithTheme(page, DAY_1_PATH, "light");
    const headerStatus = page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]');
    const progress = page.locator('[data-state="lesson-progress"]');
    const day1Bar = progress.locator('[data-slot="day-indicators"] li[data-day="1"]');
    const day2Bar = progress.locator('[data-slot="day-indicators"] li[data-day="2"]');
    await expect(headerStatus).toHaveAttribute("data-status", "in-progress");
    await expect(headerStatus).toHaveText("In Progress");
    await expect(day1Bar).toHaveAttribute("data-status", "in-progress");
    await expect(day1Bar).toHaveAttribute("aria-label", "Day 1: In Progress");
    await expect(day2Bar).toHaveAttribute("data-status", "not-started");
    await expect(progress).toContainText("0 of 5 days completed");
    await expect(progress.getByText(/Current day: Day 1/)).toHaveText("Current day: Day 1 · 0%");

    // Complete Day 1 without practicing.
    await page.getByRole("button", { name: "Complete Day", exact: true }).click();
    await expect(progress).toContainText("1 of 5 days completed");
    await expect(progress.getByText(/Current day: Day 2/)).toHaveText("Current day: Day 2 · 20%");
    await expect(headerStatus).toHaveAttribute("data-status", "lesson-completed");
    await expect(headerStatus).toHaveText("Lesson Completed");
    await expect(day1Bar).toHaveAttribute("data-status", "lesson-completed");
    await expect(day1Bar).toHaveAttribute("aria-label", "Day 1: Lesson Completed, no practice recorded");
    await expect(day2Bar).toHaveAttribute("data-status", "in-progress");
    await expect(day2Bar).toHaveAttribute("aria-label", "Day 2: In Progress");
  });

  for (const theme of ["light", "dark"] as const) {
    test(`practicing without completing shows confirmed gradient pill, updates progress report immediately, keeps Day 1 in progress and percent at 0%, and replays in ${theme}`, async ({
      page,
    }) => {
      await pinEnrollment(page, () => 1);
      const sessions: ReturnType<typeof makeSession>[] = [];
      await page.route("**/api/games/putting-course/sessions?*", (route) =>
        route.fulfill({ json: sessions }),
      );

      let resolvePost!: () => void;
      const postGate = new Promise<void>((resolve) => {
        resolvePost = resolve;
      });
      let resolvePostStarted!: () => void;
      const postStarted = new Promise<void>((resolve) => {
        resolvePostStarted = resolve;
      });
      await page.route("**/api/games/putting-course/session", async (route) => {
        resolvePostStarted();
        const body = route.request().postDataJSON() as {
          dayNumber: number;
          madeByDistance: Record<string, { made: number; attempted: number }>;
        };
        await postGate;
        const madeByDist: Record<number, number> = {};
        for (const [k, v] of Object.entries(body.madeByDistance)) {
          madeByDist[Number(k)] = v.made;
        }
        sessions.push(
          makeSession("saved-day-1", body.dayNumber, madeByDist, "2026-12-03T12:00:00Z"),
        );
        await route.fulfill({ status: 201, json: { id: "saved-day-1" } });
      });

      await openWithTheme(page, DAY_1_PATH, theme);
      const progress = page.locator('[data-state="lesson-progress"]');
      await expect(progress.locator('[data-state="empty"]')).toBeVisible();
      const day1Bar = progress.locator('[data-slot="day-indicators"] li[data-day="1"]');
      const day2Bar = progress.locator('[data-slot="day-indicators"] li[data-day="2"]');
      await expect(day1Bar).toHaveAttribute("data-status", "in-progress");
      await expect(day1Bar).toHaveAttribute("aria-label", "Day 1: In Progress");
      await expect(day2Bar).toHaveAttribute("data-status", "not-started");

      // Complete all 6 stations with 3/5 makes each (18/30 = 60%).
      await completeLadderRound(page, ["make", "make", "make", "miss", "miss"]);

      // While POST is still pending, success feedback MUST NOT render. Wait
      // for the interceptor to actually receive the request first: "saving"
      // renders before the token lookup that precedes the POST.
      await expect(page.locator('[data-state="saving"]')).toBeVisible();
      await postStarted;
      try {
        await expect(page.locator('[data-state="save-success"]')).toHaveCount(0);
      } finally {
        // Confirm API persistence. Release the gate even if the assertion
        // above fails, so the pending request can settle.
        resolvePost();
      }
      const successBanner = page.locator('[data-state="save-success"]');
      await expect(successBanner).toBeVisible();
      await expect(successBanner).toContainText("Round saved · 18/30 (60%)");
      await expect(successBanner).toContainText("Progress report updated");

      // The pill must keep a gradient AND legible text over it in this theme.
      // Stops are parsed from the pill's own computed gradient, so the check
      // tracks whatever app.css renders per theme (light mixes 72% accent
      // with black; dark uses raw accent) and still requires WCAG AA (4.5:1).
      const pillStyles = await successBanner.locator(".save-success-pill").evaluate((el) => {
        const style = getComputedStyle(el);
        // Blink serializes computed colors as rgb(...) (0-255 channels),
        // color(srgb ...) (0-1 channels), or #hex; anything else (oklch,
        // lab, translucent stops) fails loudly rather than measuring garbage.
        const parseColor = (cssColor: string): [number, number, number] => {
          const scaled = (values: string[]): [number, number, number] => [
            Number(values[0]) * 255,
            Number(values[1]) * 255,
            Number(values[2]) * 255,
          ];
          let m = cssColor.match(
            /^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\)$/,
          );
          if (m) {
            if (m[4] !== undefined && Number(m[4]) < 0.99) {
              throw new Error(`Unexpected translucent stop: ${cssColor}`);
            }
            return scaled([m[1], m[2], m[3]]);
          }
          m = cssColor.match(
            /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/,
          );
          if (m) {
            if (m[4] !== undefined && Number(m[4]) < 0.99) {
              throw new Error(`Unexpected translucent stop: ${cssColor}`);
            }
            // rgb() channels are already 0-255; only srgb() ones are 0-1.
            return [Number(m[1]), Number(m[2]), Number(m[3])];
          }
          m = cssColor.match(/^#([0-9a-f]{6})$/i);
          if (m) {
            return [
              parseInt(m[1].slice(0, 2), 16),
              parseInt(m[1].slice(2, 4), 16),
              parseInt(m[1].slice(4, 6), 16),
            ];
          }
          throw new Error(`Unrecognized color format: ${cssColor}`);
        };
        // Capture the supported token forms AND the common modern ones so an
        // unsupported stop (oklch, color-mix leftovers) is rejected instead
        // of silently skipped.
        const stops = [
          ...style.backgroundImage.matchAll(
            /color-mix\([^)]*\)|color\([^)]*\)|rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)|hsl\([^)]*\)|hwb\([^)]*\)|#[0-9a-fA-F]{6,8}/g,
          ),
        ].map((match) => parseColor(match[0]));
        if (stops.length < 2) {
          throw new Error(`No gradient stops found in: ${style.backgroundImage}`);
        }
        const lum = ([r, g, b]: [number, number, number]) => {
          const f = (v: number) => {
            const c = v / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const contrast = (a: [number, number, number], b: [number, number, number]) => {
          const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
          return (l1 + 0.05) / (l2 + 0.05);
        };
        const text = parseColor(style.color);
        return {
          bgImage: style.backgroundImage,
          worst: Math.min(...stops.map((stop) => contrast(text, stop))),
        };
      });
      expect(pillStyles.bgImage).toContain("linear-gradient");
      expect(pillStyles.worst).toBeGreaterThanOrEqual(4.5);

      // Progress report updates immediately; Day 1 stays yellow In Progress until Complete Day is clicked, and % stays 0%.
      await expect(progress.locator('[data-state="latest-session"]')).toContainText("18/30(60%)");
      await expect(day1Bar).toHaveAttribute("data-status", "in-progress");
      await expect(day1Bar).toHaveAttribute("aria-label", "Day 1: In Progress, practice recorded");
      await expect(page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]')).toHaveAttribute(
        "data-status",
        "in-progress",
      );
      await expect(progress).toContainText("0 of 5 days completed");
      await expect(progress.getByText(/Current day: Day 1/)).toHaveText("Current day: Day 1 · 0%");

      // Instant replay: clicking Make clears the saved notice and starts round 2.
      await page.getByRole("button", { name: /Make/ }).click();
      await expect(page.locator('[data-state="save-success"]')).toHaveCount(0);
      await expect(page.getByTestId("putts-remaining-value")).toHaveText("4");
    });
  }

  test("completed days show gradient vs blue indicators, active day stays yellow, and practicing upgrades Lesson Completed to Completed with Practice", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 3);
    const sessions = [
      makeSession("day1-old", 1, { 10: 5, 15: 4, 20: 3, 25: 1 }, "2026-11-01T10:00:00Z"),
    ];
    await page.route("**/api/games/putting-course/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );
    await page.route("**/api/games/putting-course/session", async (route) => {
      const body = route.request().postDataJSON() as { dayNumber: number };
      sessions.push(
        makeSession(
          `day${body.dayNumber}-practice`,
          body.dayNumber,
          { 10: 4, 15: 4, 20: 4, 25: 4, 30: 4, 35: 4 },
          "2026-12-03T12:30:00Z",
        ),
      );
      await route.fulfill({ status: 201, json: { id: `day${body.dayNumber}-practice` } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");
    const headerStatus = page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]');
    const indicators = page.locator('[data-slot="day-indicators"] li');
    await expect(headerStatus).toHaveAttribute("data-status", "completed-with-practice");
    await expect(headerStatus).toHaveText("Completed with Practice");
    await expect(indicators.nth(0)).toHaveAttribute("data-status", "completed-with-practice");
    await expect(indicators.nth(0)).toHaveAttribute("aria-label", "Day 1: Completed with Practice");
    expect(
      await indicators.nth(0).evaluate((el) => getComputedStyle(el).backgroundImage),
    ).toContain("linear-gradient");
    await expect(indicators.nth(1)).toHaveAttribute("data-status", "lesson-completed");
    await expect(indicators.nth(1)).toHaveAttribute("aria-label", "Day 2: Lesson Completed, no practice recorded");
    await expect(indicators.nth(2)).toHaveAttribute("data-status", "in-progress");
    await expect(indicators.nth(2)).toHaveAttribute("aria-label", "Day 3: In Progress");
    await expect(indicators.nth(3)).toHaveAttribute("data-status", "not-started");
    // Pin each status to its semantic color token (app.css): a CSS swap of
    // blue/yellow/white between statuses fails here. completed-with-practice
    // is pinned to its gradient by the assertion above.
    const statusMismatches = await page.locator('[data-slot="day-indicators"]').evaluate((ol) => {
      const resolve = (token: string): string => {
        const probe = document.createElement("span");
        probe.style.backgroundColor = token;
        ol.appendChild(probe);
        const resolved = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return resolved;
      };
      const expectedByStatus: Record<string, string> = {
        "lesson-completed": resolve("var(--primary)"),
        "in-progress": resolve("var(--progress-in-progress)"),
        "not-started": resolve("#ffffff"),
      };
      const mismatches = Array.from(ol.children).flatMap((li) => {
        const status = (li as HTMLElement).dataset.status ?? "";
        const expected = expectedByStatus[status];
        if (!expected) return [];
        const actual = getComputedStyle(li).backgroundColor;
        return actual === expected ? [] : [`${status}: ${actual} != ${expected}`];
      });
      const solid = Object.values(expectedByStatus);
      // Distinctness within the solid statuses: two statuses sharing one
      // color would satisfy their individual pins while erasing the
      // blue/yellow distinction.
      if (new Set(solid).size !== solid.length) {
        mismatches.push(`solid status colors are not distinct: ${solid.join(", ")}`);
      }
      return mismatches;
    });
    expect(statusMismatches).toEqual([]);

    // Navigate to Day 2 (Lesson Completed without practice) and complete a practice round to upgrade it.
    await page.locator('[data-state="nav-days"]').getByRole("link", { name: "Day 2 (completed)", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/2$/);
    await expect(headerStatus).toHaveAttribute("data-status", "lesson-completed");
    await expect(headerStatus).toHaveText("Lesson Completed");

    await completeLadderRound(page, ["make", "make", "make", "make", "miss"]);

    await expect(page.locator('[data-state="save-success"]')).toContainText("Round saved · 24/30 (80%)");
    await expect(page.locator('[data-state="latest-session"]')).toContainText("24/30(80%)");
    await expect(headerStatus).toHaveAttribute("data-status", "completed-with-practice");
    await expect(headerStatus).toHaveText("Completed with Practice");
    await expect(indicators.nth(0)).toHaveAttribute("data-status", "completed-with-practice");
    await expect(indicators.nth(1)).toHaveAttribute("data-status", "completed-with-practice");
    await expect(indicators.nth(2)).toHaveAttribute("data-status", "in-progress");
  });

  test("failed session submission shows error state without fake success and recovers on retry", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    const sessions: ReturnType<typeof makeSession>[] = [];
    await page.route("**/api/games/putting-course/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );

    let attempts = 0;
    const bodies: Array<{
      dayNumber: number;
      madeByDistance: Record<string, { made: number; attempted: number }>;
    }> = [];
    await page.route("**/api/games/putting-course/session", async (route) => {
      attempts += 1;
      const body = route.request().postDataJSON() as {
        dayNumber: number;
        madeByDistance: Record<string, { made: number; attempted: number }>;
      };
      bodies.push(body);
      if (attempts === 1) {
        await route.fulfill({ status: 500, json: { error: "Database unavailable" } });
        return;
      }
      const madeByDist: Record<number, number> = {};
      for (const [k, v] of Object.entries(body.madeByDistance)) {
        madeByDist[Number(k)] = v.made;
      }
      sessions.push(
        makeSession("retry-saved", body.dayNumber, madeByDist, "2026-12-03T13:00:00Z"),
      );
      await route.fulfill({ status: 201, json: { id: "retry-saved" } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");
    await completeLadderRound(page);

    const errorAlert = page.locator('[data-state="save-error"]');
    await expect(errorAlert).toBeVisible();
    await expect(errorAlert).toContainText("Database unavailable");
    await expect(page.locator('[data-state="save-success"]')).toHaveCount(0);
    await expect(page.locator('[data-state="lesson-progress"] [data-state="empty"]')).toBeVisible();
    await expect(page.locator('[data-slot="day-indicators"] li[data-day="1"]')).toHaveAttribute(
      "data-status",
      "in-progress",
    );
    await expect(page.locator('[data-slot="day-indicators"] li[data-day="1"]')).toHaveAttribute(
      "aria-label",
      "Day 1: In Progress",
    );

    // Retry save succeeds and updates everything cleanly.
    await errorAlert.getByRole("button", { name: "Retry save" }).click();
    await expect(errorAlert).toHaveCount(0);
    await expect(page.locator('[data-state="save-success"]')).toContainText("Round saved · 30/30 (100%)");
    await expect(page.locator('[data-state="latest-session"]')).toContainText("30/30(100%)");
    // The retry must resubmit the SAME round for the SAME lesson: identical
    // payload to the failed attempt, still scoped to Day 1.
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[1].dayNumber).toBe(1);
    await expect(page.locator('[data-slot="day-indicators"] li[data-day="1"]')).toHaveAttribute(
      "data-status",
      "in-progress",
    );
    await expect(page.locator('[data-slot="day-indicators"] li[data-day="1"]')).toHaveAttribute(
      "aria-label",
      "Day 1: In Progress, practice recorded",
    );
    await expect(page.getByTestId("putts-remaining-value")).toHaveText("5");
    // "5" also shows on the completed board; only a fresh round resets the
    // station back to 10ft, so pin that too.
    await expect(page.getByTestId("current-distance-value")).toHaveText("10ft");
  });

  test("defers practice claims until sessions load instead of flashing false no-practice state", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 3);
    const sessions = [
      makeSession("day1-practiced", 1, { 10: 5, 15: 4, 20: 3, 25: 2 }, "2026-11-01T10:00:00Z"),
    ];

    let resolveSessions!: () => void;
    const sessionsGate = new Promise<void>((resolve) => {
      resolveSessions = resolve;
    });
    let resolveSessionsStarted!: () => void;
    const sessionsStarted = new Promise<void>((resolve) => {
      resolveSessionsStarted = resolve;
    });
    await page.route("**/api/games/putting-course/sessions?*", async (route) => {
      resolveSessionsStarted();
      await sessionsGate;
      await route.fulfill({ json: sessions });
    });

    const day1Bar = page.locator('[data-slot="day-indicators"] li[data-day="1"]');
    const headerStatus = page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]');
    try {
      await openWithTheme(page, DAY_1_PATH, "light");
      await sessionsStarted;

      await expect(day1Bar).toBeVisible();
      await expect(day1Bar).toHaveAttribute("data-status", "unknown");
      await expect(day1Bar).toHaveAttribute("aria-label", "Day 1");
      await expect(headerStatus).toHaveText("Lesson Completed");
      await expect(page.getByText(/no practice recorded/i)).toHaveCount(0);
      expect(
        await page.evaluate(() => document.body.innerHTML.toLowerCase()),
      ).not.toContain("no practice recorded");
    } finally {
      resolveSessions();
    }

    await expect(day1Bar).toHaveAttribute("data-status", "completed-with-practice");
    await expect(day1Bar).toHaveAttribute("aria-label", "Day 1: Completed with Practice");
    await expect(
      day1Bar.locator('span[aria-hidden="true"]:not([data-slot="indicator-label"])'),
    ).toHaveText("✓");
    await expect(headerStatus).toHaveText("Completed with Practice");
  });

  test("day indicators do not overflow their tracks on compact mobile viewports", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 3);
    const sessions = [
      makeSession("day1-practiced", 1, { 10: 5, 15: 4, 20: 3, 25: 2 }, "2026-11-01T10:00:00Z"),
    ];
    await page.route("**/api/games/putting-course/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );

    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(DAY_1_PATH);

    const indicators = page.locator('[data-slot="day-indicators"] li');
    const day1Bar = page.locator('[data-slot="day-indicators"] li[data-day="1"]');
    await expect(day1Bar).toHaveAttribute("data-status", "completed-with-practice");

    const assertIndicatorsFit = async () => {
      const completedWithPracticeCount = await page
        .locator('[data-slot="day-indicators"] li[data-status="completed-with-practice"]')
        .count();
      expect(completedWithPracticeCount).toBeGreaterThanOrEqual(1);

      const overflowing = await indicators.evaluateAll((lis) =>
        lis.flatMap((li) => {
          if (li.scrollWidth <= li.clientWidth) return [];
          const text = (li.textContent ?? "").trim();
          return [
            `day=${li.getAttribute("data-day")} status=${li.getAttribute("data-status")} text=${JSON.stringify(text)} scrollWidth=${li.scrollWidth} clientWidth=${li.clientWidth}`,
          ];
        }),
      );
      expect(overflowing).toEqual([]);
    };

    await assertIndicatorsFit();

    await page.setViewportSize({ width: 375, height: 700 });
    await assertIndicatorsFit();
  });
});
