import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native type stripping requires the explicit extension.
import { buildLessonDayViewModel, getLessonDayState, learnDayHref } from "./lesson-day-view-model.ts";

function build(overrides: Partial<Parameters<typeof buildLessonDayViewModel>[0]> = {}) {
  return buildLessonDayViewModel({
    courseTitle: "Putting Course",
    dayNumber: 1,
    totalDays: 5,
    title: "Gateway Putts",
    description: "Start close and build rhythm.",
    currentDay: 1,
    courseSlug: "putting-course",
    ...overrides,
  });
}

test("heading is 'Day N: title' so the /^Day N:/ spec pin holds", () => {
  const viewModel = build();

  assert.equal(viewModel.heading, "Day 1: Gateway Putts");
  assert.match(viewModel.heading, /^Day 1:/);
});

test("eyebrow falls back to 'Course' when the course title is missing", () => {
  const viewModel = build({ courseTitle: "" });

  assert.equal(viewModel.eyebrow, "Course");
});

test("description passes through unchanged — content is spec-pinned", () => {
  const description = "Putt from the marking spot, not the tee.";
  const viewModel = build({ description });

  assert.equal(viewModel.description, description);
});

test("the current day is completable, in-progress, and offers no continue CTA", () => {
  const viewModel = build({ dayNumber: 2, currentDay: 2 });

  assert.equal(viewModel.dayState, "current");
  assert.equal(viewModel.dayStatus, "in-progress");
  assert.equal(viewModel.canComplete, true);
  assert.equal(viewModel.continueCta, null);
});

test("a completed day cannot re-complete, distinguishes practice, and continues to the next day", () => {
  const withoutPractice = build({ dayNumber: 1, currentDay: 2 });

  assert.equal(withoutPractice.dayState, "completed");
  assert.equal(withoutPractice.dayStatus, "lesson-completed");
  assert.equal(withoutPractice.canComplete, false);
  assert.deepEqual(withoutPractice.continueCta, {
    label: "Continue to Day 2",
    href: "/app/courses/putting-course/learn/day/2",
  });

  const withPractice = build({ dayNumber: 1, currentDay: 2, practicedDays: [1] });
  assert.equal(withPractice.dayStatus, "completed-with-practice");
});

test("completing the final day finishes back at the course home", () => {
  const viewModel = build({
    dayNumber: 2,
    totalDays: 2,
    currentDay: 3,
    title: "Final Ladder",
  });

  assert.equal(viewModel.dayState, "completed");
  assert.deepEqual(viewModel.continueCta, {
    label: "Finish Course",
    href: "/app/courses/putting-course",
  });
});

test("day state helper covers the three states the sidebar renders", () => {
  assert.equal(getLessonDayState(1, 2), "completed");
  assert.equal(getLessonDayState(2, 2), "current");
  assert.equal(getLessonDayState(3, 2), "locked");
  // The canonical URL helper the sidebar links build from.
  assert.equal(learnDayHref("putting-course", 3), "/app/courses/putting-course/learn/day/3");
});

test("progress summarizes completed days, active day, and completed course state", () => {
  const dayOne = build({ dayNumber: 1, currentDay: 1, totalDays: 5 });
  assert.equal(dayOne.progress.completedDays, 0);
  assert.equal(dayOne.progress.totalDays, 5);
  assert.equal(dayOne.progress.percent, 0);
  assert.equal(dayOne.progress.activeDay, 1);
  assert.equal(dayOne.progress.isCourseComplete, false);
  assert.equal(dayOne.progress.dayIndicators.length, 5);

  const midCourse = build({ dayNumber: 1, currentDay: 3, totalDays: 5 });
  assert.equal(midCourse.progress.completedDays, 2);
  assert.equal(midCourse.progress.totalDays, 5);
  assert.equal(midCourse.progress.percent, 40);
  assert.equal(midCourse.progress.activeDay, 3);
  assert.equal(midCourse.progress.isCourseComplete, false);

  const finished = build({ dayNumber: 5, currentDay: 6, totalDays: 5 });
  assert.equal(finished.progress.completedDays, 5);
  assert.equal(finished.progress.totalDays, 5);
  assert.equal(finished.progress.percent, 100);
  assert.equal(finished.progress.activeDay, null);
  assert.equal(finished.progress.isCourseComplete, true);
});

test("dayIndicators resolve all four states and keep uncompleted practice in progress", () => {
  // Day 1 completed + practiced, Day 2 completed without practice,
  // Day 3 active current day with practice (stays in-progress until Complete Day),
  // Days 4-5 future locked days not started.
  const viewModel = build({
    dayNumber: 3,
    currentDay: 3,
    totalDays: 5,
    practicedDays: new Set([1, 3]),
  });

  // Percent tracks lesson completion (2/5 = 40%), not practice.
  assert.equal(viewModel.progress.completedDays, 2);
  assert.equal(viewModel.progress.percent, 40);
  assert.equal(viewModel.dayStatus, "in-progress");
  // Practice is not required to complete the current lesson.
  assert.equal(
    build({ dayNumber: 1, currentDay: 1, practicedDays: [] }).canComplete,
    true,
  );

  assert.deepEqual(viewModel.progress.dayIndicators, [
    {
      dayNumber: 1,
      status: "completed-with-practice",
      ariaLabel: "Day 1: Completed with Practice",
    },
    {
      dayNumber: 2,
      status: "lesson-completed",
      ariaLabel: "Day 2: Lesson Completed, no practice recorded",
    },
    {
      dayNumber: 3,
      status: "in-progress",
      ariaLabel: "Day 3: In Progress, practice recorded",
    },
    {
      dayNumber: 4,
      status: "not-started",
      ariaLabel: "Day 4: Not Started",
    },
    {
      dayNumber: 5,
      status: "not-started",
      ariaLabel: "Day 5: Not Started",
    },
  ]);

  // Active current day starts immediately in-progress on arrival before practice.
  const untouchedCurrent = build({
    dayNumber: 1,
    currentDay: 1,
    totalDays: 3,
    practicedDays: [],
  });
  assert.equal(untouchedCurrent.dayStatus, "in-progress");
  assert.deepEqual(
    untouchedCurrent.progress.dayIndicators.map((d) => [d.status, d.ariaLabel]),
    [
      ["in-progress", "Day 1: In Progress"],
      ["not-started", "Day 2: Not Started"],
      ["not-started", "Day 3: Not Started"],
    ],
  );
});

test("media resolves isolated fixture with ascending timestamps within duration", () => {
  const viewModel = build({ dayNumber: 1 });

  assert.equal(viewModel.media.isTemporaryFixture, true);
  assert.equal(viewModel.media.durationLabel, "06:45");
  assert.ok(viewModel.media.transcript.length >= 4);

  let previousStart = -1;
  for (const segment of viewModel.media.transcript) {
    assert.ok(segment.startSeconds > previousStart);
    assert.ok(segment.startSeconds < viewModel.media.durationSeconds);
    assert.match(segment.timestampLabel, /^\d{2}:\d{2}$/);
    previousStart = segment.startSeconds;
  }

  const withRealVideo = build({
    dayNumber: 2,
    videoUrl: "https://cdn.example.com/day-2.mp4",
  });
  assert.equal(withRealVideo.media.isTemporaryFixture, false);
  assert.equal(withRealVideo.media.videoUrl, "https://cdn.example.com/day-2.mp4");
});

test("practiceFocus uses lesson title and description and prefers backend-supplied focus when present", () => {
  const day1 = build({
    dayNumber: 1,
    title: "Stance & Grip",
    description: "Build a repeatable foundation.",
  });
  assert.deepEqual(day1.practiceFocus, {
    label: "Stance & Grip",
    cue: "Build a repeatable foundation.",
  });

  const backendFocus = build({
    dayNumber: 1,
    title: "Stance & Grip",
    description: "Build a repeatable foundation.",
    practiceFocus: "Full arm extension toward the pole.",
  });
  assert.deepEqual(backendFocus.practiceFocus, {
    label: "Stance & Grip",
    cue: "Full arm extension toward the pole.",
  });
});
