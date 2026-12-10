import { MAX_DISTANCE, MIN_DISTANCE, STEP_FT } from "../../game/puttingLadder/rules.js";

export interface DistanceStatsEntry {
  made: number;
  attempted: number;
}

export interface SavedSessionSummary {
  made: number;
  attempted: number;
  percentage: number;
}

export function summarizeSessionPayload(payload: {
  madeByDistance?: Record<string, DistanceStatsEntry>;
}): SavedSessionSummary {
  let made = 0;
  let attempted = 0;

  for (const stats of Object.values(payload.madeByDistance ?? {})) {
    made += stats.made ?? 0;
    attempted += stats.attempted ?? 0;
  }

  const percentage =
    attempted > 0 ? Number(((made / attempted) * 100).toFixed(1)) : 0;

  return { made, attempted, percentage };
}

export type PuttOutcome = "make" | "miss";

export interface PuttingLadderEngineState {
  status: "playing" | "completed";
  puttsPerRound: number;
  currentDistance: number;
  puttsTakenInRound: number;
  puttsMadeInRound: number;
  madeByDistance: Record<string, DistanceStatsEntry>;
}

export type StationStatus = "cleared" | "current" | "upcoming";

export interface LadderStationItem {
  distance: number;
  status: StationStatus;
  made: number;
  attempted: number;
}

export interface PuttingHudState {
  stations: LadderStationItem[];
  requiredMakes: number;
  makesNeededToAdvance: number;
  puttsRemaining: number;
  stationSecured: boolean;
  canStillAdvance: boolean;
  nextDistance: number | null;
  sessionMade: number;
  sessionAttempted: number;
  sessionPercentage: number;
  hasRecordedPutts: boolean;
  advanceGuidance: string;
}

export const LADDER_STATIONS: readonly number[] = (() => {
  const distances: number[] = [];
  for (let d = MIN_DISTANCE; d <= MAX_DISTANCE; d += STEP_FT) {
    distances.push(d);
  }
  return distances;
})();

/**
 * Derive display-only HUD readouts from the untouched Putting Ladder engine
 * state (rules.js / state.js / usePuttingLadderGame.js).
 */
export function derivePuttingHudState(
  state: PuttingLadderEngineState,
): PuttingHudState {
  const requiredMakes = Math.ceil(state.puttsPerRound / 2);
  const puttsRemaining = Math.max(
    0,
    state.puttsPerRound - state.puttsTakenInRound,
  );
  const makesNeededToAdvance = Math.max(
    0,
    requiredMakes - state.puttsMadeInRound,
  );
  const stationSecured = state.puttsMadeInRound >= requiredMakes;
  const canStillAdvance =
    state.puttsMadeInRound + puttsRemaining >= requiredMakes;
  const isFinalStation = state.currentDistance >= MAX_DISTANCE;
  const nextDistance = isFinalStation
    ? null
    : Math.min(state.currentDistance + STEP_FT, MAX_DISTANCE);

  let sessionMade = 0;
  let sessionAttempted = 0;
  for (const stats of Object.values(state.madeByDistance ?? {})) {
    sessionMade += stats.made ?? 0;
    sessionAttempted += stats.attempted ?? 0;
  }
  const sessionPercentage =
    sessionAttempted > 0
      ? Math.round((sessionMade / sessionAttempted) * 100)
      : 0;

  const isCompleted = state.status === "completed";
  const stations: LadderStationItem[] = LADDER_STATIONS.map((distance) => {
    const stat = state.madeByDistance?.[String(distance)];
    const status: StationStatus = isCompleted
      ? "cleared"
      : distance < state.currentDistance
        ? "cleared"
        : distance === state.currentDistance
          ? "current"
          : "upcoming";
    return {
      distance,
      status,
      made: stat?.made ?? 0,
      attempted: stat?.attempted ?? 0,
    };
  });

  let advanceGuidance: string;
  if (isCompleted) {
    advanceGuidance = "All stations cleared — session complete";
  } else if (stationSecured) {
    advanceGuidance = isFinalStation
      ? "35ft secured — finish this round to complete"
      : `${state.currentDistance}ft secured — finish round to step back to ${nextDistance}ft`;
  } else if (!canStillAdvance) {
    advanceGuidance = `Missed your ${requiredMakes} — finish strong`;
  } else {
    const noun = makesNeededToAdvance === 1 ? "putt" : "putts";
    advanceGuidance = `Make ${makesNeededToAdvance} ${noun} to advance`;
  }

  return {
    stations,
    requiredMakes,
    makesNeededToAdvance,
    puttsRemaining,
    stationSecured,
    canStillAdvance,
    nextDistance,
    sessionMade,
    sessionAttempted,
    sessionPercentage,
    hasRecordedPutts: sessionAttempted > 0,
    advanceGuidance,
  };
}
