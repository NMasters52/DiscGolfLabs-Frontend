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

import { openMobileWithTheme, openWithTheme, settle } from "./helpers";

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
  return page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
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

    // Practice section: launcher button, lesson focus block, and compact format (no 6-pill spam or header blurb).
    const practiceSection = page.locator('[data-state="lesson-practice"]');
    await expect(
      page.getByRole("heading", { name: "Putting ladder" }),
    ).toBeVisible();
    await expect(practiceSection).not.toContainText("Five putts per round. Make at least three");
    await expect(practiceSection.locator('[data-slot="session-focus"]')).toContainText("Day 1 Focus");
    await expect(practiceSection.locator('[data-slot="session-format"]')).toContainText(
      "5 Putts (Make 3+ to advance)",
    );
    await expect(practiceSection.locator('[data-slot="session-format"]')).toContainText("10ft – 35ft");
    await expect(
      page.getByRole("button", { name: "Start Putting Session", exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /^Make$/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Miss$/ })).toHaveCount(0);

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
    const launcher = page.getByRole("button", { name: "Start Putting Session", exact: true });
    const overlay = page.locator('[data-slot="putting-overlay"]');

    await launcher.click();
    await expect(overlay).toBeVisible();
    for (let putt = 0; putt < 7; putt++) {
      await overlay.getByRole("button", { name: "Make", exact: true }).click();
    }
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("15ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("3");

    // Sidebar stays interactive on desktop, and clicking a new day mid-round
    // warns that progress will be lost before discarding and navigating.
    await page.locator('[data-state="nav-days"]').getByRole("link", { name: "Day 2 (completed)", exact: true }).click();
    const navConfirm = page.locator('[data-slot="exit-confirm-dialog"]');
    await expect(navConfirm).toBeVisible();
    await expect(navConfirm).toHaveAttribute("data-confirm-mode", "navigate");
    await expect(navConfirm).toContainText("Leave putting session?");
    await navConfirm.getByRole("button", { name: "Keep putting", exact: true }).click();
    await expect(navConfirm).toBeHidden();
    await expect(page).toHaveURL(/\/day\/1$/);
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("15ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("3");

    await page.locator('[data-state="nav-days"]').getByRole("link", { name: "Day 2 (completed)", exact: true }).click();
    await expect(navConfirm).toBeVisible();
    await navConfirm.getByRole("button", { name: "Leave & discard", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/2$/);
    await expect(overlay).toBeHidden();
    await launcher.click();
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("5");

    await page.goBack();
    await expect(page).toHaveURL(/\/day\/1$/);
    await expect(overlay).toBeHidden();
    await launcher.click();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("5");
    await overlay.getByRole("button", { name: "Make", exact: true }).click();
    await overlay.getByRole("button", { name: "Exit", exact: true }).click();
    await page.locator('[data-slot="exit-confirm-dialog"]').getByRole("button", { name: "End session", exact: true }).click();
    await expect(overlay).toBeHidden();

    await page.getByRole("link", { name: "Continue to Day 2", exact: true }).click();
    await expect(page).toHaveURL(/\/day\/2$/);
    await launcher.click();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("5");

    // Capture the save without changing the shared development account.
    const saves: { dayNumber: number; totalPutts: number; madeByDistance: Record<string, { made: number; attempted: number }> }[] = [];
    await page.route("**/api/games/putting-ladder-v1/session", route => {
      saves.push(route.request().postDataJSON());
      return route.fulfill({ status: 201, json: { id: "day-switch-regression" } });
    });
    for (let putt = 0; putt < 30; putt++) {
      await overlay.getByRole("button", { name: "Make", exact: true }).click();
    }
    await expect.poll(() => saves.length).toBe(1);
    await expect(overlay.locator('[data-slot="victory-screen"]')).toBeVisible();
    await overlay.getByRole("button", { name: "Done", exact: true }).click();
    await expect(overlay).toBeHidden();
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

  test("Complete Day and putting overlay operate end-to-end from the keyboard with focus trap and restore", async ({ page }) => {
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

    // Launch the overlay from the keyboard, verify Tab stays trapped inside
    // while open, record a Make via Space, and exit via Escape + confirmation
    // with focus returning to the launcher.
    const launcher = page.getByRole("button", {
      name: "Start Putting Session",
      exact: true,
    });
    await launcher.focus();
    await expect(launcher).toBeFocused();
    await page.keyboard.press("Enter");

    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();

    for (let stop = 0; stop < 6; stop += 1) {
      await page.keyboard.press("Tab");
      const inside = await page.evaluate(() =>
        Boolean(
          document.activeElement?.closest('[data-slot="putting-overlay"]'),
        ),
      );
      expect(inside, `Tab stop ${stop + 1} stays inside the open overlay`).toBe(
        true,
      );
    }

    const makeButton = overlay.getByRole("button", { name: "Make", exact: true });
    await makeButton.focus();
    await expect(makeButton).toBeFocused();
    await page.keyboard.press("Space");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("4");
    await expect(overlay.locator('[data-slot="putting-live-status"]')).toContainText(
      /Make at 10 feet.*4 putts remaining/i,
    );

    await page.keyboard.press("Escape");
    const confirm = page.locator('[data-slot="exit-confirm-dialog"]');
    await expect(confirm).toBeVisible();

    // Canceling the exit confirm via "Keep putting" or Escape keeps focus
    // inside the overlay rather than dropping to document.body.
    await confirm.getByRole("button", { name: "Keep putting", exact: true }).click();
    await expect(confirm).toBeHidden();
    expect(
      await page.evaluate(() =>
        Boolean(
          document.activeElement?.closest('[data-slot="putting-overlay"]'),
        ),
      ),
      "focus returns inside overlay after clicking Keep putting",
    ).toBe(true);
    await page.keyboard.press("Tab");
    expect(
      await page.evaluate(() =>
        Boolean(
          document.activeElement?.closest('[data-slot="putting-overlay"]'),
        ),
      ),
      "next Tab stays trapped inside overlay after Keep putting",
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(confirm).toBeHidden();
    expect(
      await page.evaluate(() =>
        Boolean(
          document.activeElement?.closest('[data-slot="putting-overlay"]'),
        ),
      ),
      "focus returns inside overlay after dismissing confirm with Escape",
    ).toBe(true);

    await page.keyboard.press("Escape");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "End session", exact: true }).focus();
    await page.keyboard.press("Enter");

    await expect(overlay).toBeHidden();
    await expect(launcher).toBeFocused();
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
    // Launch the overlay and clear all 6 stations (10ft..35ft) with >= 3/5 makes.
    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    const missBtn = overlay.getByRole("button", { name: "Miss", exact: true });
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
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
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
    await expect(empty).toContainText(/start a putting session/i);
    await expect(empty).not.toContainText(/the putting ladder above/i);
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
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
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
      await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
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
      await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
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
      // Save transitions the overlay into the victory screen with the confirmed
      // gradient pill while Progress Report updates live behind it.
      const overlay = page.locator('[data-slot="putting-overlay"]');
      const victoryScreen = overlay.locator('[data-slot="victory-screen"]');
      await expect(victoryScreen).toBeVisible();
      const successBanner = victoryScreen.locator('[data-state="save-success"]');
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

      // Progress report updates immediately behind the overlay; Day 1 stays yellow In Progress until Complete Day is clicked, and % stays 0%.
      await expect(progress.locator('[data-state="latest-session"]')).toContainText("18/30(60%)");
      await expect(day1Bar).toHaveAttribute("data-status", "in-progress");
      await expect(day1Bar).toHaveAttribute("aria-label", "Day 1: In Progress, practice recorded");
      await expect(page.locator('[data-state="lesson-header"] [data-slot="lesson-status"]')).toHaveAttribute(
        "data-status",
        "in-progress",
      );
      await expect(progress).toContainText("0 of 5 days completed");
      await expect(progress.getByText(/Current day: Day 1/)).toHaveText("Current day: Day 1 · 0%");

      // Instant replay: "Run It Back" clears the victory screen and starts round 2 inside the overlay.
      await overlay.getByRole("button", { name: "Run It Back", exact: true }).click();
      await expect(victoryScreen).toHaveCount(0);
      await expect(page.locator('[data-state="save-success"]')).toHaveCount(0);
      await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
      await overlay.getByRole("button", { name: "Make", exact: true }).click();
      await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("4");
    });
  }

  test("completed days show gradient vs blue indicators, active day stays yellow, and practicing upgrades Lesson Completed to Completed with Practice", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 3);
    const sessions = [
      makeSession("day1-old", 1, { 10: 5, 15: 4, 20: 3, 25: 1 }, "2026-11-01T10:00:00Z"),
    ];
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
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

    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay.locator('[data-state="save-success"]')).toContainText("Round saved · 24/30 (80%)");
    await overlay.getByRole("button", { name: "Done", exact: true }).click();
    await expect(overlay).toBeHidden();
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
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );

    let attempts = 0;
    const bodies: Array<{
      dayNumber: number;
      madeByDistance: Record<string, { made: number; attempted: number }>;
    }> = [];
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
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

    // Retry save succeeds, shows the victory screen, and Done closes back to the launcher.
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    await errorAlert.getByRole("button", { name: "Retry save" }).click();
    await expect(errorAlert).toHaveCount(0);
    await expect(overlay.locator('[data-slot="victory-screen"]')).toBeVisible();
    await expect(overlay.locator('[data-state="save-success"]')).toContainText("Round saved · 30/30 (100%)");
    await overlay.getByRole("button", { name: "Done", exact: true }).click();
    await expect(overlay).toBeHidden();
    await expect(
      page.getByRole("button", { name: "Start Putting Session", exact: true }),
    ).toBeFocused();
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
    // Re-launching starts a fresh round at 10ft with 5 putts remaining.
    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("5");
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
  });

  test("failed save allows discarding the round without another API write", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
      route.fulfill({ json: [] }),
    );
    let attempts = 0;
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      attempts += 1;
      await route.fulfill({ status: 500, json: { error: "Temporary outage" } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");
    await completeLadderRound(page);

    const overlay = page.locator('[data-slot="putting-overlay"]');
    const errorAlert = overlay.locator('[data-state="save-error"]');
    await expect(errorAlert).toBeVisible();
    await errorAlert.getByRole("button", { name: "Discard round", exact: true }).click();

    await expect(overlay).toBeHidden();
    expect(attempts).toBe(1);
    await expect(
      page.getByRole("button", { name: "Start Putting Session", exact: true }),
    ).toBeFocused();
    await expect(page.locator('[data-state="lesson-progress"] [data-state="empty"]')).toBeVisible();
  });

  test("finishing a round while offline surfaces recovery controls and saves the identical payload on reconnect", async ({
    page,
    context,
  }) => {
    await pinEnrollment(page, () => 1);
    const sessions: ReturnType<typeof makeSession>[] = [];
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );

    const bodies: Array<{
      totalPutts: number;
      maxDistanceFt: number;
      dayNumber: number;
      madeByDistance: Record<string, { made: number; attempted: number }>;
    }> = [];

    await openWithTheme(page, DAY_1_PATH, "light");
    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();

    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    const missBtn = overlay.getByRole("button", { name: "Miss", exact: true });
    const pattern = ["make", "make", "make", "make", "miss"] as const;

    // Complete 10ft–30ft and 4 of 5 putts at 35ft before losing connectivity.
    for (let station = 0; station < 5; station++) {
      for (const action of pattern) {
        await (action === "make" ? makeBtn : missBtn).click();
      }
    }
    for (let i = 0; i < 4; i++) {
      await makeBtn.click();
    }

    const errorAlert = overlay.locator('[data-state="save-error"]');
    try {
      await context.setOffline(true);
      expect(await page.evaluate(() => navigator.onLine)).toBe(false);

      // Final putt completes 35ft while offline -> must fail fast into recovery UI,
      // never hang on "Saving your round…".
      await missBtn.click();
      await expect(errorAlert).toBeVisible();
      await expect(overlay.locator('[data-state="saving"]')).toHaveCount(0);
      await expect(overlay.getByTestId("makes-needed-value")).toHaveText(
        "35ft cleared — save failed",
      );
      await expect(errorAlert).toContainText("Could not save this round");
      await expect(errorAlert).toContainText(/offline/i);
      await expect(
        errorAlert.getByRole("button", { name: "Retry save", exact: true }),
      ).toBeVisible();
      await expect(
        errorAlert.getByRole("button", { name: "Discard round", exact: true }),
      ).toBeVisible();

      // Retrying while still offline fails fast again and keeps the pending round intact.
      await errorAlert.getByRole("button", { name: "Retry save", exact: true }).click();
      await expect(errorAlert).toBeVisible();
      await expect(overlay.locator('[data-state="saving"]')).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }

    // Reconnect and verify Retry save submits the exact completed payload.
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      const body = route.request().postDataJSON() as {
        totalPutts: number;
        maxDistanceFt: number;
        dayNumber: number;
        madeByDistance: Record<string, { made: number; attempted: number }>;
      };
      bodies.push(body);
      const madeByDist: Record<number, number> = {};
      for (const [k, v] of Object.entries(body.madeByDistance)) {
        madeByDist[Number(k)] = v.made;
      }
      sessions.push(
        makeSession("offline-recovered", body.dayNumber, madeByDist, "2026-12-23T14:00:00Z"),
      );
      await route.fulfill({ status: 201, json: { id: "offline-recovered" } });
    });

    await errorAlert.getByRole("button", { name: "Retry save", exact: true }).click();
    await expect(errorAlert).toHaveCount(0);
    await expect(overlay.locator('[data-slot="victory-screen"]')).toBeVisible();
    await expect(overlay.locator('[data-state="save-success"]')).toContainText(
      "Round saved · 24/30 (80%)",
    );

    expect(bodies).toHaveLength(1);
    expect(bodies[0].totalPutts).toBe(30);
    expect(bodies[0].maxDistanceFt).toBe(35);
    expect(bodies[0].dayNumber).toBe(1);
    expect(bodies[0].madeByDistance).toEqual({
      "10": { made: 4, attempted: 5 },
      "15": { made: 4, attempted: 5 },
      "20": { made: 4, attempted: 5 },
      "25": { made: 4, attempted: 5 },
      "30": { made: 4, attempted: 5 },
      "35": { made: 4, attempted: 5 },
    });

    await overlay.getByRole("button", { name: "Done", exact: true }).click();
    await expect(overlay).toBeHidden();
    await expect(page.locator('[data-state="latest-session"]')).toContainText("24/30(80%)");
  });

  test("stalled save request times out cleanly into the retry/discard recovery state", async ({
    page,
  }) => {
    test.setTimeout(60_000);
    await pinEnrollment(page, () => 1);
    const sessions: ReturnType<typeof makeSession>[] = [];
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
      route.fulfill({ json: sessions }),
    );

    let attempts = 0;
    const bodies: Array<{
      dayNumber: number;
      madeByDistance: Record<string, { made: number; attempted: number }>;
    }> = [];
    let releaseStalled!: () => void;
    const stalledGate = new Promise<void>((resolve) => {
      releaseStalled = resolve;
    });

    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      attempts += 1;
      const body = route.request().postDataJSON() as {
        dayNumber: number;
        madeByDistance: Record<string, { made: number; attempted: number }>;
      };
      bodies.push(body);
      if (attempts === 1) {
        // Hold the first request open until the client AbortSignal.timeout fires.
        await stalledGate;
        await route.abort("timedout").catch(() => {});
        return;
      }
      const madeByDist: Record<number, number> = {};
      for (const [k, v] of Object.entries(body.madeByDistance)) {
        madeByDist[Number(k)] = v.made;
      }
      sessions.push(
        makeSession("timeout-recovered", body.dayNumber, madeByDist, "2026-12-23T14:05:00Z"),
      );
      await route.fulfill({ status: 201, json: { id: "timeout-recovered" } });
    });

    try {
      await openWithTheme(page, DAY_1_PATH, "light");
      await completeLadderRound(page);

      const overlay = page.locator('[data-slot="putting-overlay"]');
      const errorAlert = overlay.locator('[data-state="save-error"]');

      await expect(overlay.locator('[data-state="saving"]')).toBeVisible();
      await expect(errorAlert).toBeVisible({ timeout: 25_000 });
      await expect(errorAlert).toContainText(/timed out/i);

      await errorAlert.getByRole("button", { name: "Retry save", exact: true }).click();
      await expect(errorAlert).toHaveCount(0);
      await expect(overlay.locator('[data-slot="victory-screen"]')).toBeVisible();
      expect(bodies).toHaveLength(2);
      expect(bodies[1]).toEqual(bodies[0]);
    } finally {
      releaseStalled();
    }
  });

  test("desktop overlay stays inside the content region, resizes with sidebar collapse/expand, and confirms mid-round exit", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    const writes: unknown[] = [];
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      writes.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, json: { id: "unexpected" } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");

    const launcher = page.getByRole("button", {
      name: "Start Putting Session",
      exact: true,
    });
    await launcher.click();

    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute("data-mode", "desktop");

    // Top bar and sidebar remain uncovered and interactive.
    const headerBox = await page.locator('[data-slot="sidebar-inset"] > header').first().boundingBox();
    const sidebarBox = await page.locator('[data-slot="sidebar-container"]').boundingBox();
    const expandedOverlayBox = await overlay.boundingBox();
    expect(headerBox).not.toBeNull();
    expect(sidebarBox).not.toBeNull();
    expect(expandedOverlayBox).not.toBeNull();
    expect(Math.round(expandedOverlayBox!.y)).toBeGreaterThanOrEqual(
      Math.round(headerBox!.y + headerBox!.height),
    );
    expect(Math.round(expandedOverlayBox!.x)).toBeGreaterThanOrEqual(
      Math.round(sidebarBox!.x + sidebarBox!.width),
    );

    // Collapsing the sidebar keeps the overlay open and widens it to fill the freed space.
    const toggleSidebar = page.locator('[data-slot="sidebar-trigger"]');
    await toggleSidebar.click();
    await expect(overlay).toBeVisible();
    await expect.poll(async () => {
      const box = await overlay.boundingBox();
      return box ? Math.round(box.width) : 0;
    }).toBeGreaterThan(Math.round(expandedOverlayBox!.width) + 150);

    // Expanding the sidebar narrows the overlay back in place.
    await toggleSidebar.click();
    await expect.poll(async () => {
      const box = await overlay.boundingBox();
      return box ? Math.round(box.width) : 0;
    }).toBeCloseTo(Math.round(expandedOverlayBox!.width), -1);

    // Record 2 makes mid-round and verify HUD readouts.
    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    await makeBtn.click();
    await makeBtn.click();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("3");
    await expect(overlay.getByTestId("makes-needed-value")).toContainText("Make 1 putt to advance");
    await expect(overlay.getByTestId("session-tally")).toContainText("Session: 2/2");

    // Clicking Exit opens confirmation; cancelling keeps in-progress state intact.
    await overlay.getByRole("button", { name: "Exit", exact: true }).click();
    const confirm = page.locator('[data-slot="exit-confirm-dialog"]');
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("End session?");
    await confirm.getByRole("button", { name: "Keep putting", exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(overlay).toBeVisible();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("3");

    // Pressing Escape also opens confirmation; confirming discards with no partial write.
    await page.keyboard.press("Escape");
    await expect(confirm).toBeVisible();
    await confirm.getByRole("button", { name: "End session", exact: true }).click();
    await expect(overlay).toBeHidden();
    await expect(launcher).toBeFocused();
    expect(writes).toHaveLength(0);
  });

  test("desktop sidebar navigation mid-round prompts before leaving for Dashboard or Sessions", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 3);
    await mockSessions(page);
    const writes: unknown[] = [];
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      writes.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, json: { id: "unexpected" } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");
    const launcher = page.getByRole("button", {
      name: "Start Putting Session",
      exact: true,
    });
    const overlay = page.locator('[data-slot="putting-overlay"]');
    const confirm = page.locator('[data-slot="exit-confirm-dialog"]');
    const sidebarNav = page.locator('[data-slot="sidebar-container"]');

    await launcher.click();
    await expect(overlay).toBeVisible();
    await overlay.getByRole("button", { name: "Make", exact: true }).click();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("4");

    // Clicking Dashboard mid-round opens the navigation-loss modal; cancelling keeps progress.
    await sidebarNav.locator('[data-sidebar="menu-button"]', { hasText: "Dashboard" }).click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toHaveAttribute("data-confirm-mode", "navigate");
    await expect(confirm).toContainText("Leave putting session?");
    await expect(confirm).toContainText(/progress will be lost/i);
    await confirm.getByRole("button", { name: "Keep putting", exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(page).toHaveURL(/\/day\/1$/);
    await expect(overlay).toBeVisible();
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("4");

    // Clicking Sessions mid-round prompts again; confirming discards and navigates there.
    await sidebarNav.locator('[data-sidebar="menu-button"]', { hasText: "Sessions" }).click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toHaveAttribute("data-confirm-mode", "navigate");
    await confirm.getByRole("button", { name: "Leave & discard", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/sessions$/);
    await expect(overlay).toBeHidden();
    expect(writes).toHaveLength(0);
  });

  test("desktop sidebar navigation during an in-flight save avoids discard language and lets the background save complete", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    let savedSessions: unknown[] = [];
    await page.route("**/api/games/putting-ladder-v1/sessions*", (route) =>
      route.fulfill({ json: savedSessions }),
    );

    let markSaveRequested!: () => void;
    const saveRequested = new Promise<void>((resolve) => {
      markSaveRequested = resolve;
    });
    let releaseSave!: () => void;
    const saveReleased = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      markSaveRequested();
      await saveReleased;
      savedSessions = [
        {
          id: "bg-save-1",
          dayNumber: 1,
          maxDistanceFt: 35,
          durationSeconds: 45,
          createdAt: "2026-10-08T12:00:00Z",
          overall: { made: 30, attempted: 30, percentage: 100 },
          distanceStats: Object.fromEntries(
            [10, 15, 20, 25, 30, 35].map((d) => [
              d,
              { made: 5, attempted: 5, percentage: 100 },
            ]),
          ),
        },
      ];
      await route.fulfill({ status: 201, json: { id: "bg-save-1" } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");
    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    const confirm = page.locator('[data-slot="exit-confirm-dialog"]');
    const sidebarNav = page.locator('[data-slot="sidebar-container"]');

    for (let putt = 0; putt < 30; putt++) {
      await overlay.getByRole("button", { name: "Make", exact: true }).click();
    }
    await saveRequested;
    await expect(overlay.locator('[data-state="saving"]')).toBeVisible();

    await sidebarNav.locator('[data-sidebar="menu-button"]', { hasText: "Sessions" }).click();
    await expect(confirm).toBeVisible();
    await expect(confirm).toContainText("Saving your round");
    await expect(confirm).toContainText(/finishes in the background/i);
    await expect(confirm.getByRole("button", { name: "Wait here", exact: true })).toBeVisible();
    await expect(confirm.getByRole("button", { name: "Leave & discard", exact: true })).toHaveCount(0);

    await confirm.getByRole("button", { name: "Leave page", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/sessions$/);
    await expect(overlay).toBeHidden();

    // Release the in-flight save after navigation; hook-level onSuccess invalidates
    // the sessions query so the newly saved round appears on the Sessions page.
    releaseSave();
    await expect(page.getByText(/Overall:.*30\/30/).first()).toBeVisible();
  });

  test("resizing across the md breakpoint reflows the overlay without losing in-progress round state", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await openMobileWithTheme(page, DAY_1_PATH, "light", { width: 390, height: 844 });

    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute("data-mode", "mobile");

    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    await makeBtn.click();
    await makeBtn.click();
    await makeBtn.click();
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("2");
    await expect(overlay.getByTestId("session-tally")).toContainText("Session: 3/3");

    // Cross md to desktop: state survives intact and overlay reflows into desktop mode.
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute("data-mode", "desktop");
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("2");
    await expect(overlay.getByTestId("session-tally")).toContainText("Session: 3/3");

    // Cross back below md to mobile: state still survives intact.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(overlay).toBeVisible();
    await expect(overlay).toHaveAttribute("data-mode", "mobile");
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("2");
    await expect(overlay.getByTestId("session-tally")).toContainText("Session: 3/3");
  });

  test("fifth putt visibly fills the fifth bubble before advancing to the next station", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");

    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();

    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    const missBtn = overlay.getByRole("button", { name: "Miss", exact: true });
    for (let i = 0; i < 4; i++) {
      await makeBtn.click();
    }
    await expect(overlay.locator('[data-putt-slot="5"]')).toHaveAttribute(
      "data-outcome",
      "pending",
    );

    // 5th putt fills bubble 5 immediately while holding 10ft / 0 putts left
    // and locking Make/Miss until the transition cue finishes.
    await missBtn.click();
    await expect(overlay.locator('[data-putt-slot="5"]')).toHaveAttribute(
      "data-outcome",
      "miss",
    );
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("10ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("0");
    await expect(makeBtn).toBeDisabled();
    await expect(missBtn).toBeDisabled();

    // After the 2s beat, the board advances to 15ft with 5 fresh bubbles and re-enabled controls.
    await expect(overlay.getByTestId("current-distance-value")).toHaveText("15ft");
    await expect(overlay.getByTestId("putts-remaining-value")).toHaveText("5");
    await expect(makeBtn).toBeEnabled();
    await expect(missBtn).toBeEnabled();
    await expect(overlay.locator('[data-putt-slot="5"]')).toHaveAttribute(
      "data-outcome",
      "pending",
    );
  });

  test("distance completion renders distinct repeat and advance cues without a prototype switcher", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");

    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    await expect(overlay.locator('[data-slot="cue-variant-switcher"]')).toHaveCount(0);

    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    const missBtn = overlay.getByRole("button", { name: "Miss", exact: true });
    const cueBanner = overlay.locator('[data-slot="distance-cue-banner"]');

    // Repeat round at 10ft (2/5).
    for (const action of ["make", "make", "miss", "miss", "miss"] as const) {
      await (action === "make" ? makeBtn : missBtn).click();
    }
    await expect(cueBanner).toBeVisible();
    await expect(cueBanner).toHaveAttribute("data-cue-kind", "repeat");
    await expect(cueBanner).toContainText("Run 10ft back");

    // Advance from 10ft to 15ft (3/5) after buttons re-enable.
    for (const action of ["make", "make", "make", "miss", "miss"] as const) {
      await (action === "make" ? makeBtn : missBtn).click();
    }
    await expect(cueBanner).toBeVisible();
    await expect(cueBanner).toHaveAttribute("data-cue-kind", "advance");
    await expect(cueBanner).toContainText("Level up! 10ft → 15ft");
  });

  test("undo reverts putts mid-round, during the transition beat, across stations, and back to empty", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");

    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();

    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    const missBtn = overlay.getByRole("button", { name: "Miss", exact: true });
    const undoBtn = overlay.getByRole("button", { name: "Undo last putt", exact: true });
    const remaining = overlay.getByTestId("putts-remaining-value");
    const distance = overlay.getByTestId("current-distance-value");
    const tally = overlay.getByTestId("session-tally");
    const station10 = overlay.locator('[data-station="10"]');
    const feedback = overlay.locator('[data-slot="putt-feedback"]');
    const slot = (n: number) => overlay.locator(`[data-putt-slot="${n}"]`);

    await expect(undoBtn).toBeDisabled();

    // Mid-round: Make, Miss, then undo the Miss.
    await makeBtn.click();
    await missBtn.click();
    await expect(tally).toContainText("Session: 1/2");
    await undoBtn.click();
    await expect(slot(2)).toHaveAttribute("data-outcome", "pending");
    await expect(slot(1)).toHaveAttribute("data-outcome", "make");
    await expect(remaining).toHaveText("4");
    await expect(tally).toContainText("Session: 1/1");
    await expect(feedback).toHaveAttribute("data-feedback-kind", "undo");
    await expect(feedback).toHaveText("Undid miss");
    await expect(overlay.getByTestId("makes-needed-value")).toContainText("Make 2 putts to advance");

    // Finish 10ft (4 makes + 1 miss) and undo during the 2s transition beat.
    for (let i = 0; i < 3; i++) await makeBtn.click();
    await missBtn.click();
    await expect(overlay.locator('[data-slot="distance-cue-banner"]')).toBeVisible();
    await undoBtn.click();
    await expect(overlay.locator('[data-slot="distance-cue-banner"]')).toBeHidden();
    await expect(distance).toHaveText("10ft");
    await expect(remaining).toHaveText("1");
    await expect(slot(4)).toHaveAttribute("data-outcome", "make");
    await expect(slot(5)).toHaveAttribute("data-outcome", "pending");
    await expect(makeBtn).toBeEnabled();
    // The cancelled transition never advances the board.
    await page.waitForTimeout(2300);
    await expect(distance).toHaveText("10ft");

    // Advance to 15ft, let the beat finish, then undo across the station boundary.
    await makeBtn.click();
    await expect(distance).toHaveText("15ft");
    await expect(remaining).toHaveText("5");
    await undoBtn.click();
    await expect(distance).toHaveText("10ft");
    await expect(remaining).toHaveText("1");
    for (let n = 1; n <= 4; n++) {
      await expect(slot(n)).toHaveAttribute("data-outcome", "make");
    }
    await expect(station10).toContainText("4/4");

    // Undo everything: 10ft returns to an empty tile and Undo disables.
    for (let i = 0; i < 4; i++) await undoBtn.click();
    await expect(station10).toContainText("—");
    await expect(tally).toHaveText("Session: 0/0");
    await expect(undoBtn).toBeDisabled();

    // Exit still confirms at 0 putts (with non-discard copy) even after undoing every putt.
    await overlay.getByRole("button", { name: "Exit", exact: true }).click();
    const exitConfirm = page.locator('[data-slot="exit-confirm-dialog"]');
    await expect(exitConfirm).toBeVisible();
    await expect(exitConfirm).toContainText("End session?");
    await expect(exitConfirm).toContainText("Leave this putting session?");
    await exitConfirm.getByRole("button", { name: "Keep putting", exact: true }).click();
    await expect(exitConfirm).toBeHidden();
    await expect(overlay).toBeVisible();

    // With no recorded putts, the mid-round navigation blocker no longer prompts.
    await page
      .locator('[data-slot="sidebar-container"] [data-sidebar="menu-button"]', { hasText: "Dashboard" })
      .click();
    await expect(page.locator('[data-slot="exit-confirm-dialog"]')).toHaveCount(0);
    await expect(page).toHaveURL(/\/app\/dashboard/);
  });

  test("Ctrl+Z undoes the last putt but not while the exit confirmation is open", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    await openWithTheme(page, DAY_1_PATH, "light");

    await page.getByRole("button", { name: "Start Putting Session", exact: true }).click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    const makeBtn = overlay.getByRole("button", { name: "Make", exact: true });
    const remaining = overlay.getByTestId("putts-remaining-value");

    await makeBtn.click();
    await makeBtn.click();
    await expect(remaining).toHaveText("3");

    await page.keyboard.press("Control+Shift+Z");
    await expect(remaining).toHaveText("3");
    await page.keyboard.press("Control+Z");
    await expect(remaining).toHaveText("4");

    await overlay.getByRole("button", { name: "Exit", exact: true }).click();
    const confirm = page.locator('[data-slot="exit-confirm-dialog"]');
    await expect(confirm).toBeVisible();
    await page.keyboard.press("Control+Z");
    await page.keyboard.press("Meta+Z");
    await confirm.getByRole("button", { name: "Keep putting", exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(remaining).toHaveText("4");

    await page.keyboard.press("Meta+Z");
    await expect(remaining).toHaveText("5");
  });

  test("undo is unavailable once 35ft completes, through save error and the Victory Screen", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 1);
    await mockSessions(page);
    let failNext = true;
    await page.route("**/api/games/putting-ladder-v1/session", async (route) => {
      if (failNext) {
        failNext = false;
        await route.fulfill({ status: 500, json: { error: "Temporary outage" } });
        return;
      }
      await route.fulfill({ status: 201, json: { id: "session-undo" } });
    });

    await openWithTheme(page, DAY_1_PATH, "light");
    await completeLadderRound(page);

    const overlay = page.locator('[data-slot="putting-overlay"]');
    const undoBtn = overlay.getByRole("button", { name: "Undo last putt", exact: true });
    const errorAlert = overlay.locator('[data-state="save-error"]');
    await expect(errorAlert).toBeVisible();
    await expect(undoBtn).toBeDisabled();
    await page.keyboard.press("Control+Z");
    await expect(errorAlert).toBeVisible();

    await errorAlert.getByRole("button", { name: /retry/i }).click();
    await expect(overlay.getByTestId("session-tally")).toContainText("Final:");
    await expect(undoBtn).toHaveCount(0);
  });

  test("lesson completion and practice cards stay within bounds at 771x676 with expanded sidebar", async ({
    page,
  }) => {
    await pinEnrollment(page, () => 6);
    await mockSessions(page);
    await page.setViewportSize({ width: 771, height: 676 });
    await openWithTheme(page, DAY_1_PATH, "light");

    for (const selector of [
      '[data-state="lesson-practice"]',
      '[data-state="lesson-completion"]',
    ]) {
      const section = page.locator(selector);
      await expect(section).toBeVisible();
      const sectionBox = await section.boundingBox();
      expect(sectionBox).not.toBeNull();
      const controls = section.locator("a, button");
      const count = await controls.count();
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const box = await controls.nth(i).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x + box!.width).toBeLessThanOrEqual(
          sectionBox!.x + sectionBox!.width + 1,
        );
      }
    }

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(771);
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
    await page.route("**/api/games/putting-ladder-v1/sessions?*", async (route) => {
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
    await page.route("**/api/games/putting-ladder-v1/sessions?*", (route) =>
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
