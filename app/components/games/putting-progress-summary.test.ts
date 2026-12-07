import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native type stripping requires the explicit extension.
import { findNextFocus, getLatestSessionForDay, getPracticedDays, type PuttingSessionSummary } from "./putting-progress-summary.ts";

function makeSession(
  overrides: Partial<PuttingSessionSummary> = {},
): PuttingSessionSummary {
  return {
    id: "session-1",
    dayNumber: 1,
    createdAt: "2026-11-01T12:00:00Z",
    overall: { made: 19, attempted: 30, percentage: 63.3 },
    distanceStats: {
      "10": { made: 5, attempted: 5, percentage: 100 },
      "15": { made: 5, attempted: 5, percentage: 100 },
      "20": { made: 4, attempted: 5, percentage: 80 },
      "25": { made: 2, attempted: 5, percentage: 40 },
      "30": { made: 2, attempted: 5, percentage: 40 },
      "35": { made: 1, attempted: 5, percentage: 20 },
    },
    ...overrides,
  };
}

test("getLatestSessionForDay picks newest matching course-day session regardless of order and excludes independent sessions", () => {
  assert.equal(getLatestSessionForDay([], 1, "course-1"), null);
  assert.equal(getLatestSessionForDay(null, 1, "course-1"), null);

  const day1Old = makeSession({
    id: "day1-old",
    dayNumber: 1,
    createdAt: "2026-11-01T10:00:00Z",
  });
  const day1New = makeSession({
    id: "day1-new",
    dayNumber: 1,
    createdAt: "2026-11-03T10:00:00Z",
  });
  const day1Mid = makeSession({
    id: "day1-mid",
    dayNumber: 1,
    createdAt: "2026-11-02T10:00:00Z",
  });
  const day2 = makeSession({
    id: "day2",
    dayNumber: 2,
    createdAt: "2026-11-03T10:00:00Z",
  });
  const independent = makeSession({
    id: "independent",
    dayNumber: null,
    createdAt: "2026-11-05T10:00:00Z",
  });
  const otherCourse = makeSession({
    id: "other-course",
    dayNumber: 1,
    courseId: "course-other",
    createdAt: "2026-11-06T10:00:00Z",
  });

  const sessions = [day1Old, day1New, day1Mid, day2, independent, otherCourse];

  assert.equal(getLatestSessionForDay(sessions, 1, "course-1")?.id, "day1-new");
  assert.equal(getLatestSessionForDay(sessions, 2, "course-1")?.id, "day2");
  assert.equal(getLatestSessionForDay(sessions, 3, "course-1"), null);
});

test("getPracticedDays collects unique lesson days while ignoring independent and other-course sessions", () => {
  const sessions = [
    makeSession({ id: "s1", dayNumber: 1, courseId: "course-1" }),
    makeSession({ id: "s2", dayNumber: 1, courseId: "course-1" }),
    makeSession({ id: "s3", dayNumber: 4 }),
    makeSession({ id: "s4", dayNumber: null }),
    makeSession({ id: "s5", dayNumber: undefined }),
    makeSession({ id: "s6", dayNumber: 2, course: "other-course" }),
  ];

  const practiced = getPracticedDays(sessions, "course-1");
  assert.deepEqual([...practiced].sort((a, b) => a - b), [1, 4]);
});

test("findNextFocus picks the closest station under 60% when multiple stations miss", () => {
  const focus = findNextFocus(makeSession());
  assert.deepEqual(focus, {
    distance: 25,
    stat: { made: 2, attempted: 5, percentage: 40 },
    allCleared: false,
  });
});

test("findNextFocus picks weakest station when all >= 60% and breaks ties toward furthest", () => {
  const allCleared = makeSession({
    distanceStats: {
      "10": { made: 5, attempted: 5, percentage: 100 },
      "15": { made: 4, attempted: 5, percentage: 80 },
      "20": { made: 3, attempted: 5, percentage: 60 },
      "25": { made: 3, attempted: 5, percentage: 60 },
    },
  });
  assert.deepEqual(findNextFocus(allCleared), {
    distance: 25,
    stat: { made: 3, attempted: 5, percentage: 60 },
    allCleared: true,
  });

  const perfect = makeSession({
    distanceStats: {
      "10": { made: 5, attempted: 5, percentage: 100 },
      "15": { made: 5, attempted: 5, percentage: 100 },
      "20": { made: 5, attempted: 5, percentage: 100 },
      "25": { made: 5, attempted: 5, percentage: 100 },
      "30": { made: 5, attempted: 5, percentage: 100 },
      "35": { made: 5, attempted: 5, percentage: 100 },
    },
  });
  assert.deepEqual(findNextFocus(perfect), {
    distance: 35,
    stat: { made: 5, attempted: 5, percentage: 100 },
    allCleared: true,
  });
});

test("findNextFocus returns null when no stations were attempted", () => {
  assert.equal(findNextFocus({ distanceStats: {} }), null);
  assert.equal(findNextFocus({ distanceStats: undefined }), null);
});
