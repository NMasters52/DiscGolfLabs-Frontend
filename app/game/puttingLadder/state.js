import { evaluateRoundOutcome, MIN_DISTANCE } from "./rules";

export function createInitialState(puttsPerRound) {
  return {
    status: "playing",

    puttsPerRound,
    currentDistance: MIN_DISTANCE,

    puttsTakenInRound: 0,
    puttsMadeInRound: 0,

    madeByDistance: {},

    // Ordered "make" | "miss" outcomes for the current station's round.
    roundOutcomes: [],
    // Stack of { snapshot, outcome } entries, one per recorded putt, so any
    // putt in the active session can be undone (including across stations).
    history: [],

    startedAt: Date.now(),
  };
}

function recordHistory(state, outcome) {
  const snapshot = {
    currentDistance: state.currentDistance,
    puttsTakenInRound: state.puttsTakenInRound,
    puttsMadeInRound: state.puttsMadeInRound,
    madeByDistance: state.madeByDistance,
    roundOutcomes: state.roundOutcomes,
  };
  return {
    history: [...state.history, { snapshot, outcome }],
    roundOutcomes: [...state.roundOutcomes, outcome],
  };
}

export function canUndoPutt(state) {
  return state.status === "playing" && state.history.length > 0;
}

export function undoPutt(state) {
  if (!canUndoPutt(state)) return state;
  const { snapshot } = state.history[state.history.length - 1];
  return {
    ...state,
    ...snapshot,
    history: state.history.slice(0, -1),
  };
}

export function onMake(state) {
  const distance = state.currentDistance.toString();

  return {
    ...state,
    ...recordHistory(state, "make"),
    puttsTakenInRound: state.puttsTakenInRound + 1,
    puttsMadeInRound: state.puttsMadeInRound + 1,
    madeByDistance: {
      ...state.madeByDistance,
      [distance]: {
        made: (state.madeByDistance[distance]?.made || 0) + 1,
        attempted: (state.madeByDistance[distance]?.attempted || 0) + 1,
      },
    },
  };
}

export function onMiss(state) {
  const distance = state.currentDistance.toString();
  return {
    ...state,
    ...recordHistory(state, "miss"),
    puttsTakenInRound: state.puttsTakenInRound + 1,

    madeByDistance: {
      ...state.madeByDistance,
      [distance]: {
        made: state.madeByDistance[distance]?.made || 0, // Don't increment
        attempted: (state.madeByDistance[distance]?.attempted || 0) + 1, // Increment
      },
    },
  };
}

export function buildGameSessionPayload(state) {
  const totalPutts = Object.values(state.madeByDistance).reduce(
    (sum, stats) => sum + stats.attempted,
    0,
  );

  return {
    totalPutts,
    maxDistanceFt: state.currentDistance,
    durationSeconds: Math.floor((Date.now() - state.startedAt) / 1000),
    madeByDistance: state.madeByDistance,
  };
}

export function endRound(state) {
  const { nextDistance, gameComplete } = evaluateRoundOutcome({
    currentDistance: state.currentDistance,
    makes: state.puttsMadeInRound,
    puttsPerRound: state.puttsPerRound,
  });

  if (gameComplete) {
    return {
      ...state,
      status: "completed",
      puttsTakenInRound: 0,
      puttsMadeInRound: 0,
      roundOutcomes: [],
    };
  }

  return {
    ...state,
    currentDistance: nextDistance,
    puttsTakenInRound: 0,
    puttsMadeInRound: 0,
    roundOutcomes: [],
  };
}
