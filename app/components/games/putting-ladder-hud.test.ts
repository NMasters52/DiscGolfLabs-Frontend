import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native type stripping requires the explicit extension.
import { derivePuttingHudState, LADDER_STATIONS, summarizeSessionPayload } from "./putting-ladder-hud.ts";

test("LADDER_STATIONS spans 10ft through 35ft in 5ft increments", () => {
  assert.deepEqual(LADDER_STATIONS, [10, 15, 20, 25, 30, 35]);
});

test("derivePuttingHudState tracks station statuses, makes needed, and running session tally", () => {
  const hud = derivePuttingHudState({
    status: "playing",
    puttsPerRound: 5,
    currentDistance: 20,
    puttsTakenInRound: 2,
    puttsMadeInRound: 1,
    madeByDistance: {
      "10": { made: 4, attempted: 5 },
      "15": { made: 3, attempted: 5 },
      "20": { made: 1, attempted: 2 },
    },
  });

  assert.equal(hud.requiredMakes, 3);
  assert.equal(hud.puttsRemaining, 3);
  assert.equal(hud.makesNeededToAdvance, 2);
  assert.equal(hud.stationSecured, false);
  assert.equal(hud.canStillAdvance, true);
  assert.equal(hud.nextDistance, 25);
  assert.equal(hud.sessionMade, 8);
  assert.equal(hud.sessionAttempted, 12);
  assert.equal(hud.sessionPercentage, 67);
  assert.equal(hud.hasRecordedPutts, true);
  assert.equal(hud.advanceGuidance, "Make 2 putts to advance");
  assert.deepEqual(
    hud.stations.map((s) => ({ d: s.distance, status: s.status })),
    [
      { d: 10, status: "cleared" },
      { d: 15, status: "cleared" },
      { d: 20, status: "current" },
      { d: 25, status: "upcoming" },
      { d: 30, status: "upcoming" },
      { d: 35, status: "upcoming" },
    ],
  );
});

test("derivePuttingHudState reports secured and repeat states accurately", () => {
  const secured = derivePuttingHudState({
    status: "playing",
    puttsPerRound: 5,
    currentDistance: 35,
    puttsTakenInRound: 3,
    puttsMadeInRound: 3,
    madeByDistance: { "35": { made: 3, attempted: 3 } },
  });
  assert.equal(secured.stationSecured, true);
  assert.equal(secured.makesNeededToAdvance, 0);
  assert.equal(secured.nextDistance, null);
  assert.match(secured.advanceGuidance, /35ft secured/i);

  const repeating = derivePuttingHudState({
    status: "playing",
    puttsPerRound: 5,
    currentDistance: 15,
    puttsTakenInRound: 3,
    puttsMadeInRound: 0,
    madeByDistance: { "15": { made: 0, attempted: 3 } },
  });
  assert.equal(repeating.stationSecured, false);
  assert.equal(repeating.canStillAdvance, false);
  assert.match(repeating.advanceGuidance, /missed your 3.*finish strong/i);
});

test("summarizeSessionPayload totals made, attempted, and rounded percentage", () => {
  assert.deepEqual(
    summarizeSessionPayload({
      madeByDistance: {
        "10": { made: 5, attempted: 5 },
        "15": { made: 4, attempted: 5 },
        "20": { made: 3, attempted: 5 },
      },
    }),
    { made: 12, attempted: 15, percentage: 80 },
  );
  assert.deepEqual(summarizeSessionPayload({ madeByDistance: {} }), {
    made: 0,
    attempted: 0,
    percentage: 0,
  });
});
