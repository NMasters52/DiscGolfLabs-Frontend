import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native type stripping requires the explicit extension.
import { createSessionsViewModel, formatDuration } from "./view-model.ts";

const readyInput = {
  sessionsLoading: false,
  sessionsError: null,
};

function session(overrides = {}) {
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
  const viewModel = createSessionsViewModel({
    sessionsLoading: true,
    sessionsError: null,
    sessions: [session()],
  });

  assert.equal(viewModel.state, "loading");
  assert.equal(viewModel.totalSessionsLabel, null);
});

test("empty state points players to standalone practice", () => {
  const viewModel = createSessionsViewModel({ ...readyInput, sessions: [] });

  assert.equal(viewModel.state, "empty");
  assert.equal(viewModel.totalSessionsLabel, null);
  assert.equal(viewModel.practiceHref, "/app/practice");
});

test("loadError surfaces the fetch failure", () => {
  const viewModel = createSessionsViewModel({
    ...readyInput,
    sessionsError: new Error("Failed to fetch game sessions"),
  });

  assert.equal(viewModel.state, "loadError");
  assert.equal(viewModel.errorMessage, "Failed to fetch game sessions");
});

test("ready rows mix course and standalone sessions newest-first", () => {
  const viewModel = createSessionsViewModel({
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
        id: "newer-course",
        createdAt: "2026-10-07T12:00:00Z",
        dayNumber: 2,
        overall: { made: 27, attempted: 30, percentage: 90 },
      }),
    ],
  });

  assert.equal(viewModel.state, "ready");
  assert.equal(viewModel.totalSessionsLabel, "Total Sessions: 3");
  assert.deepEqual(
    viewModel.rows.map((row) => row.id),
    ["standalone", "newer-course", "older"],
  );
  assert.equal(viewModel.rows[0].heading, "Free Practice");
  assert.equal(viewModel.rows[0].isStandalone, true);
  assert.equal(viewModel.rows[0].overallLabel, "25/30(83.3%)");
  assert.equal(viewModel.rows[1].heading, "Day 2");
  assert.equal(viewModel.rows[1].isStandalone, false);
  assert.equal(viewModel.rows[1].overallLabel, "27/30(90%)");
});

test("distance rows sort ascending by feet", () => {
  const viewModel = createSessionsViewModel({
    ...readyInput,
    sessions: [session()],
  });

  assert.deepEqual(
    viewModel.rows[0].distanceRows.map((row) => row.feetLabel),
    ["10ft", "15ft"],
  );
});

test("duration formatting stays minute/second", () => {
  assert.equal(formatDuration(60), "1m 0s");
  assert.equal(formatDuration(65), "1m 5s");
  assert.equal(formatDuration(undefined), "—");
});

test("classifies standalone by courseId rather than dayNumber alone", () => {
  const viewModel = createSessionsViewModel({
    ...readyInput,
    sessions: [
      session({ id: "course-no-day", courseId: "course-1", dayNumber: null }),
    ],
  });

  assert.equal(viewModel.rows[0].isStandalone, false);
  assert.equal(viewModel.rows[0].heading, "Course Session");
});
