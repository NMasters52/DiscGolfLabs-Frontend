import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native type stripping requires the explicit extension.
import { createMyStatsViewModel, formatDuration, type SessionRecord } from "./view-model.ts";

const readyInput = {
  sessionsLoading: false,
  sessionsError: null,
  timeZone: "UTC",
  now: new Date("2026-10-09T18:00:00Z"),
};

function session(overrides: Partial<SessionRecord> = {}): SessionRecord {
  return {
    id: "session-1",
    courseId: "course-1",
    dayNumber: 1,
    maxDistanceFt: 35,
    durationSeconds: 90,
    createdAt: "2026-10-07T12:00:00Z",
    overall: { made: 30, attempted: 30, percentage: 100 },
    distanceStats: {
      "15": { made: 5, attempted: 5, percentage: 100 },
      "10": { made: 5, attempted: 5, percentage: 100 },
    },
    ...overrides,
  };
}

test("loading state wins while sessions are pending", () => {
  const vm = createMyStatsViewModel({
    sessionsLoading: true,
    sessionsError: null,
    sessions: [session()],
  });

  assert.equal(vm.state, "loading");
  assert.equal(vm.overview, null);
  assert.equal(vm.latestSession, null);
});

test("loadError surfaces the fetch failure message", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessionsError: new Error("Failed to fetch game sessions"),
  });

  assert.equal(vm.state, "loadError");
  assert.equal(vm.errorMessage, "Failed to fetch game sessions");
});

test("empty state points players to standalone practice", () => {
  const vm = createMyStatsViewModel({ ...readyInput, sessions: [] });

  assert.equal(vm.state, "empty");
  assert.equal(vm.practiceHref, "/app/practice");
  assert.equal(vm.overview, null);
  assert.equal(vm.rows.length, 0);
});

test("computes weighted lifetime accuracy and putt totals rather than averaging session percentages", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessions: [
      session({
        id: "short-perfect",
        createdAt: "2026-10-08T12:00:00Z",
        overall: { made: 5, attempted: 5, percentage: 100 },
        distanceStats: {
          "10": { made: 5, attempted: 5, percentage: 100 },
        },
      }),
      session({
        id: "long-rough",
        createdAt: "2026-10-09T12:00:00Z",
        overall: { made: 15, attempted: 30, percentage: 50 },
        distanceStats: {
          "10": { made: 3, attempted: 5, percentage: 60 },
          "15": { made: 4, attempted: 10, percentage: 40 },
        },
      }),
    ],
  });

  assert.equal(vm.state, "ready");
  // Unweighted average would be 75%, weighted is 20/35 = 57.142... -> 57.1%
  assert.deepEqual(vm.overview?.totalPutts, {
    attempted: 35,
    made: 20,
    missed: 15,
  });
  assert.equal(vm.overview?.overallAccuracy, 57.1);
  assert.equal(vm.overview?.totalSessions, 2);

  // Per-distance lifetime accuracy is also weighted:
  // 10ft: (5+3)/(5+5) = 8/10 = 80%; 15ft: 4/10 = 40%
  assert.deepEqual(vm.accuracyByDistance, [
    {
      distanceFt: 10,
      feetLabel: "10ft",
      made: 8,
      attempted: 10,
      percentage: 80,
    },
    {
      distanceFt: 15,
      feetLabel: "15ft",
      made: 4,
      attempted: 10,
      percentage: 40,
    },
  ]);
});

test("computes current and best streaks in local timezone and deduplicates same-day sessions", () => {
  // America/New_York in October is EDT (UTC-4).
  // 2026-10-07T02:30:00Z -> Oct 6 22:30 local
  // 2026-10-07T15:00:00Z -> Oct 7 11:00 local
  // 2026-10-08T01:00:00Z -> Oct 7 21:00 local (same local day as above)
  // 2026-10-08T18:00:00Z -> Oct 8 14:00 local (yesterday relative to Oct 9)
  const vm = createMyStatsViewModel({
    sessionsLoading: false,
    sessionsError: null,
    timeZone: "America/New_York",
    now: new Date("2026-10-09T15:00:00Z"), // Oct 9 11:00 EDT
    sessions: [
      session({ id: "old-1", createdAt: "2026-10-01T16:00:00Z" }),
      session({ id: "old-2", createdAt: "2026-10-02T16:00:00Z" }),
      session({ id: "old-3", createdAt: "2026-10-03T16:00:00Z" }),
      session({ id: "old-4", createdAt: "2026-10-04T16:00:00Z" }),
      session({ id: "recent-1", createdAt: "2026-10-07T02:30:00Z" }),
      session({ id: "recent-2a", createdAt: "2026-10-07T15:00:00Z" }),
      session({ id: "recent-2b", createdAt: "2026-10-08T01:00:00Z" }),
      session({ id: "recent-3", createdAt: "2026-10-08T18:00:00Z" }),
    ],
  });

  assert.equal(vm.overview?.streak.current, 3);
  assert.equal(vm.overview?.streak.best, 4);
  assert.equal(vm.overview?.streak.practicedToday, false);
  assert.equal(vm.overview?.streak.lastPracticeDateLabel, "Oct 8, 2026");
});

test("resets current streak to 0 when the latest practice is older than yesterday while keeping best", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    now: new Date("2026-10-12T12:00:00Z"),
    sessions: [
      session({ id: "s1", createdAt: "2026-10-08T12:00:00Z" }),
      session({ id: "s2", createdAt: "2026-10-09T12:00:00Z" }),
      session({ id: "s3", createdAt: "2026-10-10T12:00:00Z" }),
    ],
  });

  assert.equal(vm.overview?.streak.current, 0);
  assert.equal(vm.overview?.streak.best, 3);
  assert.equal(vm.overview?.streak.practicedToday, false);
});

test("handles spring-forward and fall-back DST transitions without breaking streaks", () => {
  // America/New_York spring-forward: 2026-03-08 (23-hour day)
  const springVm = createMyStatsViewModel({
    sessionsLoading: false,
    sessionsError: null,
    timeZone: "America/New_York",
    now: new Date("2026-03-09T16:00:00Z"),
    sessions: [
      session({ id: "s1", createdAt: "2026-03-07T18:00:00Z" }),
      session({ id: "s2", createdAt: "2026-03-08T18:00:00Z" }),
      session({ id: "s3", createdAt: "2026-03-09T14:00:00Z" }),
    ],
  });

  assert.equal(springVm.overview?.streak.current, 3);
  assert.equal(springVm.overview?.streak.best, 3);
  assert.equal(springVm.overview?.streak.practicedToday, true);

  // America/New_York fall-back: 2026-11-01 (25-hour day)
  const fallVm = createMyStatsViewModel({
    sessionsLoading: false,
    sessionsError: null,
    timeZone: "America/New_York",
    now: new Date("2026-11-02T16:00:00Z"),
    sessions: [
      session({ id: "f1", createdAt: "2026-10-31T18:00:00Z" }),
      session({ id: "f2", createdAt: "2026-11-01T18:00:00Z" }),
      session({ id: "f3", createdAt: "2026-11-02T15:00:00Z" }),
    ],
  });

  assert.equal(fallVm.overview?.streak.current, 3);
  assert.equal(fallVm.overview?.streak.best, 3);
  assert.equal(fallVm.overview?.streak.practicedToday, true);
});

test("builds per-distance accuracy over time oldest-to-newest and picks first distance with >= 2 sessions as default", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessions: [
      session({
        id: "newer",
        createdAt: "2026-10-09T12:00:00Z",
        distanceStats: {
          "15": { made: 4, attempted: 5, percentage: 80 },
          "20": { made: 3, attempted: 5, percentage: 60 },
        },
      }),
      session({
        id: "older",
        createdAt: "2026-10-07T12:00:00Z",
        distanceStats: {
          "10": { made: 5, attempted: 5, percentage: 100 },
          "15": { made: 2, attempted: 5, percentage: 40 },
        },
      }),
    ],
  });

  assert.deepEqual(vm.accuracyOverTime.availableDistances, [10, 15, 20]);
  // 10ft only has 1 session, 15ft has 2 sessions -> defaultDistance is 15
  assert.equal(vm.accuracyOverTime.defaultDistance, 15);
  assert.deepEqual(
    vm.accuracyOverTime.seriesByDistance[15].map((point) => ({
      sessionId: point.sessionId,
      percentage: point.percentage,
      made: point.made,
      attempted: point.attempted,
    })),
    [
      { sessionId: "older", percentage: 40, made: 2, attempted: 5 },
      { sessionId: "newer", percentage: 80, made: 4, attempted: 5 },
    ],
  );
  assert.equal(vm.accuracyOverTime.seriesByDistance[10].length, 1);
});

test("falls back to first practiced distance when every distance has only one session", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessions: [
      session({
        id: "only-one",
        createdAt: "2026-10-09T12:00:00Z",
        distanceStats: {
          "20": { made: 4, attempted: 5, percentage: 80 },
          "10": { made: 5, attempted: 5, percentage: 100 },
        },
      }),
    ],
  });

  assert.deepEqual(vm.accuracyOverTime.availableDistances, [10, 20]);
  assert.equal(vm.accuracyOverTime.defaultDistance, 10);
  assert.equal(vm.accuracyOverTime.seriesByDistance[10].length, 1);
});

test("sorts session history newest-first, exposes latestSession, and classifies standalone vs course sessions", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessions: [
      session({ id: "older", createdAt: "2026-10-01T12:00:00Z", dayNumber: 1 }),
      session({
        id: "standalone",
        courseId: null,
        dayNumber: null,
        createdAt: "2026-10-09T12:00:00Z",
        overall: { made: 25, attempted: 30, percentage: 83.3 },
      }),
      session({
        id: "course-no-day",
        courseId: "course-1",
        dayNumber: null,
        createdAt: "2026-10-07T12:00:00Z",
        overall: { made: 27, attempted: 30, percentage: 90 },
      }),
    ],
  });

  assert.deepEqual(
    vm.rows.map((row) => row.id),
    ["standalone", "course-no-day", "older"],
  );
  assert.equal(vm.rows[0].heading, "Free Practice");
  assert.equal(vm.rows[0].isStandalone, true);
  assert.equal(vm.rows[0].overallLabel, "25/30(83.3%)");
  assert.equal(vm.rows[1].heading, "Course Session");
  assert.equal(vm.rows[1].isStandalone, false);
  assert.equal(vm.rows[2].heading, "Day 1");

  assert.equal(vm.latestSession?.id, "standalone");
  assert.equal(vm.latestSession?.heading, "Free Practice");
  assert.equal(vm.latestSession?.made, 25);
  assert.equal(vm.latestSession?.attempted, 30);
  assert.equal(vm.latestSession?.missed, 5);
  assert.equal(vm.latestSession?.percentage, 83.3);
  assert.deepEqual(
    vm.latestSession?.distanceRows.map((row) => row.feetLabel),
    ["10ft", "15ft"],
  );
});

test("keeps streak alive when a session timestamp lands on tomorrow local time (clock skew or westward travel)", () => {
  // Asia/Tokyo is UTC+9. At 2026-10-09T14:00:00Z it is Oct 9 23:00 local.
  // Sessions at Oct 8 16:00Z (Oct 9 01:00 local) and Oct 9 16:00Z (Oct 10 01:00 local)
  // have todayIndex = Oct 9 and latestIndex = Oct 10 (gap = -1).
  const vm = createMyStatsViewModel({
    sessionsLoading: false,
    sessionsError: null,
    timeZone: "Asia/Tokyo",
    now: new Date("2026-10-09T14:00:00Z"),
    sessions: [
      session({ id: "s1", createdAt: "2026-10-08T16:00:00Z" }),
      session({ id: "s2", createdAt: "2026-10-09T16:00:00Z" }),
    ],
  });

  assert.equal(vm.overview?.streak.current, 2);
  assert.equal(vm.overview?.streak.best, 2);
  assert.equal(vm.overview?.streak.practicedToday, true);
});

test("ignores far-future sessions (2+ days ahead) so they neither invent nor mask a current streak", () => {
  const onlyFuture = createMyStatsViewModel({
    ...readyInput,
    now: new Date("2026-10-09T18:00:00Z"),
    sessions: [session({ id: "future", createdAt: "2026-11-08T12:00:00Z" })],
  });
  assert.equal(onlyFuture.overview?.streak.current, 0);

  const realStreakPlusFuture = createMyStatsViewModel({
    ...readyInput,
    now: new Date("2026-10-09T18:00:00Z"),
    sessions: [
      session({ id: "d1", createdAt: "2026-10-07T12:00:00Z" }),
      session({ id: "d2", createdAt: "2026-10-08T12:00:00Z" }),
      session({ id: "d3", createdAt: "2026-10-09T12:00:00Z" }),
      session({ id: "stray", createdAt: "2026-11-08T12:00:00Z" }),
    ],
  });
  assert.equal(realStreakPlusFuture.overview?.streak.current, 3);
  assert.equal(realStreakPlusFuture.overview?.streak.best, 3);
  assert.equal(realStreakPlusFuture.overview?.streak.practicedToday, true);
});

test("clamps out-of-range or non-finite percentages to 0..100 for progress bar safety", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessions: [
      session({
        id: "weird",
        overall: { made: 6, attempted: 5, percentage: 120 },
        distanceStats: {
          "10": { made: 6, attempted: 5, percentage: 120 },
          "15": { made: -1, attempted: 5, percentage: -20 },
          "20": { made: 0, attempted: 5, percentage: Number.NaN },
        },
      }),
    ],
  });

  assert.equal(vm.overview?.overallAccuracy, 100);
  assert.equal(vm.rows[0].percentage, 100);
  assert.deepEqual(
    vm.rows[0].distanceRows.map((d) => d.percentage),
    [100, 0, 0],
  );
  assert.deepEqual(
    vm.accuracyByDistance.map((d) => d.percentage),
    [100, 0, 0],
  );
});

test("assigns unique fallback ids when session id or createdAt is missing or duplicated", () => {
  const vm = createMyStatsViewModel({
    ...readyInput,
    sessions: [
      session({ id: undefined, createdAt: "2026-10-09T12:00:00Z" }),
      session({ id: undefined, createdAt: "2026-10-09T12:00:00Z" }),
      session({ id: undefined, createdAt: "" }),
    ],
  });

  const ids = vm.rows.map((row) => row.id);
  assert.equal(new Set(ids).size, 3);
  for (const id of ids) {
    assert.ok(typeof id === "string" && id.length > 0);
  }
});

test("duration formatting stays minute/second and clamps negative or fractional values", () => {
  assert.equal(formatDuration(60), "1m 0s");
  assert.equal(formatDuration(65), "1m 5s");
  assert.equal(formatDuration(90.6), "1m 31s");
  assert.equal(formatDuration(-15), "0m 0s");
  assert.equal(formatDuration(undefined), "—");
});
