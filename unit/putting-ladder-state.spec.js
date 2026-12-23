import { test, expect } from "@playwright/test";
import {
  buildGameSessionPayload,
  canUndoPutt,
  createInitialState,
  endRound,
  onMake,
  onMiss,
  undoPutt,
} from "../app/game/puttingLadder/state.js";

// Mirrors usePuttingLadderGame: record each putt, closing the round on the 5th.
function playAll(state, outcomes) {
  return outcomes.reduce((acc, outcome) => {
    const next = outcome === "make" ? onMake(acc) : onMiss(acc);
    return next.puttsTakenInRound === next.puttsPerRound ? endRound(next) : next;
  }, state);
}

test("a fresh session has nothing to undo", () => {
  const state = createInitialState(5);
  expect(canUndoPutt(state)).toBe(false);
  expect(undoPutt(state)).toBe(state);
});

test("undo mid-round restores the previous putt count, outcomes, and station stats", () => {
  const start = createInitialState(5);
  const afterTwo = playAll(start, ["make", "miss"]);
  expect(afterTwo.history.at(-1).outcome).toBe("miss");

  const undone = undoPutt(afterTwo);
  expect(undone.puttsTakenInRound).toBe(1);
  expect(undone.puttsMadeInRound).toBe(1);
  expect(undone.roundOutcomes).toEqual(["make"]);
  expect(undone.madeByDistance).toEqual({ 10: { made: 1, attempted: 1 } });
  expect(undone.history).toHaveLength(1);
  expect(undone.history.at(-1).outcome).toBe("make");
});

test("undo across a station boundary returns to putt 4 of 5 on the previous station", () => {
  const start = createInitialState(5);
  const at15 = playAll(start, ["make", "make", "make", "miss", "make"]);
  expect(at15.currentDistance).toBe(15);
  expect(at15.puttsTakenInRound).toBe(0);
  expect(at15.roundOutcomes).toEqual([]);

  const undone = undoPutt(at15);
  expect(undone.currentDistance).toBe(10);
  expect(undone.puttsTakenInRound).toBe(4);
  expect(undone.puttsMadeInRound).toBe(3);
  expect(undone.roundOutcomes).toEqual(["make", "make", "make", "miss"]);
  expect(undone.madeByDistance).toEqual({ 10: { made: 3, attempted: 4 } });
});

test("undo after a repeat round restores the 4 prior outcomes at the same station", () => {
  const start = createInitialState(5);
  const repeating = playAll(start, ["miss", "miss", "miss", "miss", "miss"]);
  expect(repeating.currentDistance).toBe(10);
  expect(repeating.puttsTakenInRound).toBe(0);

  const undone = undoPutt(repeating);
  expect(undone.puttsTakenInRound).toBe(4);
  expect(undone.roundOutcomes).toEqual(["miss", "miss", "miss", "miss"]);
});

test("undoing every putt returns to the initial empty state and disables undo", () => {
  const start = { ...createInitialState(5), startedAt: 1_000 };
  let state = playAll(start, ["make", "miss", "make", "make", "miss", "miss"]);
  while (canUndoPutt(state)) state = undoPutt(state);

  expect(state.currentDistance).toBe(10);
  expect(state.puttsTakenInRound).toBe(0);
  expect(state.madeByDistance).toEqual({});
  expect(state.roundOutcomes).toEqual([]);
  expect(state.history).toEqual([]);
  expect(state.startedAt).toBe(1_000);
});

test("undo is a no-op once the ladder is completed", () => {
  const completed = { ...playAll(createInitialState(5), ["make"]), status: "completed" };
  expect(canUndoPutt(completed)).toBe(false);
  expect(undoPutt(completed)).toBe(completed);
  expect(buildGameSessionPayload(completed).totalPutts).toBe(1);
});
