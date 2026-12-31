/**
 * Standalone Putting Ladder play (/app/practice and Dashboard quick launch).
 *
 * Runs for both `free` (unenrolled) and `paid` (enrolled) accounts to prove
 * that any signed-in player can play Putting Ladder outside a course and have
 * completed rounds save into the shared stats and session history.
 */
import { expect, test } from "@playwright/test";

import {
  bottomBar,
  openMobileWithTheme,
  openWithTheme,
  settle,
} from "./helpers";

const PRACTICE_PATH = "/app/practice";
const SESSIONS_PATH = "/app/sessions";
const DASHBOARD_PATH = "/app/dashboard";

test.describe("standalone practice", () => {
  test("any signed-in user can record a standalone round from /app/practice and see it in sessions and dashboard", async ({
    page,
  }) => {
    test.setTimeout(90_000);

    const initialSessionsResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/games/c1-step-back-v1/sessions") &&
        response.ok(),
    );
    await openWithTheme(page, PRACTICE_PATH, "light");
    const before = await (await initialSessionsResponse).json();

    await expect(
      page.getByRole("heading", { name: "C1 Step-Back" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Practice" }).first(),
    ).toHaveAttribute("aria-current", "page");

    await page
      .getByRole("button", { name: "Start Putting Session", exact: true })
      .click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText("Free Practice", { exact: true })).toBeVisible();

    const savePromise = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/games/c1-step-back-v1/session"),
      { timeout: 60_000 },
    );

    for (let putt = 0; putt < 30; putt++) {
      await overlay.getByRole("button", { name: "Make", exact: true }).click();
    }

    const saveResponse = await savePromise;
    expect(saveResponse.status()).toBe(201);
    const { id: savedId } = await saveResponse.json();
    expect(savedId).toBeTruthy();
    const sentPayload = saveResponse.request().postDataJSON();
    expect(sentPayload.courseId).toBeUndefined();
    expect(sentPayload.dayNumber).toBeUndefined();
    expect(sentPayload.totalPutts).toBe(30);
    expect(sentPayload.maxDistanceFt).toBe(35);

    const victory = overlay.locator('[data-slot="victory-screen"]');
    await expect(victory).toBeVisible();
    await expect(victory).toContainText("Stats & session history updated");

    await overlay.getByRole("button", { name: "Done", exact: true }).click();
    await expect(overlay).toBeHidden();

    // Practice page updates its Latest Session summary immediately.
    const latestCard = page.locator('[data-slot="practice-latest-session"]');
    await expect(latestCard).toContainText("Free Practice");
    await expect(latestCard.getByText(/Overall:.*30\/30/)).toBeVisible();

    // Sessions history includes the exact newly saved standalone round mixed in.
    const sessionsAfterNav = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/games/c1-step-back-v1/sessions") &&
        response.ok(),
    );
    await latestCard.getByRole("link", { name: /View all sessions/i }).click();
    await expect(page).toHaveURL(SESSIONS_PATH);
    const after: Array<{ id: string; courseId: string | null; dayNumber: number | null }> =
      await (await sessionsAfterNav).json();
    const persisted = after.find((session) => session.id === savedId);
    expect(persisted).toBeDefined();
    expect(persisted?.courseId).toBeNull();
    expect(persisted?.dayNumber).toBeNull();
    expect(after.length).toBeGreaterThanOrEqual(before.length + 1);

    const sessionList = page.getByRole("list", { name: "Session history" });
    await expect(sessionList.getByRole("listitem")).toHaveCount(after.length);
    await expect(
      sessionList.getByRole("heading", { name: "Free Practice" }).first(),
    ).toBeVisible();
    await expect(
      sessionList.getByText(/Overall:.*30\/30/).first(),
    ).toBeVisible();

    // Dashboard mixes the standalone round into Last Session and Make Rate.
    await page.goto(DASHBOARD_PATH);
    await settle(page);
    await expect(page.getByText("30/30", { exact: true })).toBeVisible();
    await expect(page.getByText("35ft", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Make rate period" }),
    ).toBeVisible();
  });

  test("dashboard quick practice card launches Putting Ladder and links to /app/practice", async ({
    page,
  }) => {
    await openWithTheme(page, DASHBOARD_PATH, "light");

    const quickPractice = page.locator('[data-slot="dashboard-quick-practice"]');
    await expect(quickPractice).toBeVisible();
    await expect(
      quickPractice.getByRole("link", { name: /Open Practice/i }),
    ).toHaveAttribute("href", PRACTICE_PATH);

    await quickPractice
      .getByRole("button", { name: "Start Putting Session", exact: true })
      .click();
    const overlay = page.locator('[data-slot="putting-overlay"]');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText("Free Practice", { exact: true })).toBeVisible();

    await overlay.getByRole("button", { name: "Exit", exact: true }).click();
    const confirm = page.locator('[data-slot="exit-confirm-dialog"]');
    await confirm.getByRole("button", { name: "End session", exact: true }).click();
    await expect(overlay).toBeHidden();

    await quickPractice.getByRole("link", { name: /Open Practice/i }).click();
    await expect(page).toHaveURL(PRACTICE_PATH);
  });

  for (const width of [320, 390]) {
    test(`/app/practice fits a ${width}px mobile viewport and opens full-screen above the bottom bar`, async ({
      page,
    }) => {
      await openMobileWithTheme(page, PRACTICE_PATH, "light", {
        width,
        height: 844,
      });
      await settle(page);

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);

      await expect(
        bottomBar(page).getByRole("link", { name: "Practice" }),
      ).toHaveAttribute("aria-current", "page");

      await page
        .getByRole("button", { name: "Start Putting Session", exact: true })
        .click();
      const overlay = page.locator('[data-slot="putting-overlay"]');
      await expect(overlay).toBeVisible();
      await expect(overlay).toHaveAttribute("data-mode", "mobile");

      await overlay.getByRole("button", { name: "Exit", exact: true }).click();
      await page
        .locator('[data-slot="exit-confirm-dialog"]')
        .getByRole("button", { name: "End session", exact: true })
        .click();
      await expect(overlay).toBeHidden();
    });
  }
});
