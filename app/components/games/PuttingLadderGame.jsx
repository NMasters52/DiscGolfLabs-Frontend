import { Compass, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBlocker } from "react-router";

import {
  evaluateRoundOutcome,
  MAX_DISTANCE,
  MIN_DISTANCE,
  PUTTING_LADDER_GAME_SLUG,
} from "../../game/puttingLadder/rules";
import { usePuttingLadderGame } from "../../game/puttingLadder/usePuttingLadderGame";
import { Button } from "../ui/button";
import { derivePuttingHudState } from "./putting-ladder-hud";
import { PuttingLadderOverlay } from "./PuttingLadderOverlay";
import { usePuttingSessionSave } from "./usePuttingSessionSave";

const PUTTS_PER_ROUND = 5;
const REQUIRED_MAKES = Math.ceil(PUTTS_PER_ROUND / 2);
const ROUND_TRANSITION_MS = 2000;

function triggerHaptic(pattern) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") {
    return;
  }
  try {
    navigator.vibrate(pattern);
  } catch {
    // Ignore browsers that reject vibration without prior gesture permissions.
  }
}

export function PuttingLadderGame({
  gameSlug = PUTTING_LADDER_GAME_SLUG,
  courseId = undefined,
  dayNumber = undefined,
  practiceFocus = undefined,
}) {
  const {
    state,
    currentDistance,
    isPlaying,
    isCompleted,
    make,
    miss,
    undo,
    reset,
    canUndo,
    lastUndoable,
    roundOutcomes,
    getPayload,
  } = usePuttingLadderGame({ puttsPerRound: PUTTS_PER_ROUND });

  const [isOpen, setIsOpen] = useState(false);
  const isOpenRef = useRef(false);
  const isNavigatingAwayRef = useRef(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [roundTransition, setRoundTransition] = useState(null);
  const [completedSession, setCompletedSession] = useState(null);
  const transitionTimerRef = useRef(null);
  const [lastFeedback, setLastFeedback] = useState(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const feedbackSeqRef = useRef(0);
  const launcherRef = useRef(null);

  const clearRoundTransition = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setRoundTransition(null);
  }, []);

  useEffect(() => () => clearRoundTransition(), [clearRoundTransition]);

  const closeAndResetOverlay = useCallback(() => {
    clearRoundTransition();
    isOpenRef.current = false;
    setShowExitConfirm(false);
    setCompletedSession(null);
    setIsOpen(false);
    setLastFeedback(null);
    setLiveAnnouncement("");
    reset();
  }, [clearRoundTransition, reset]);

  const handleSaveSuccess = useCallback(
    (summary, payload) => {
      clearRoundTransition();
      setLastFeedback(null);
      setCompletedSession({
        summary,
        payload,
        seq: ++feedbackSeqRef.current,
      });
      const updateNotice =
        payload.dayNumber != null
          ? "Progress report updated."
          : "Stats and session history updated.";
      setLiveAnnouncement(
        `Session complete! Round saved: ${summary.made} of ${summary.attempted}, ${summary.percentage} percent. ${updateNotice}`,
      );
      triggerHaptic([30, 40, 30, 40, 70]);
      // Reset the engine now so in-progress guards unblock immediately and
      // "Run It Back" starts cleanly at 10ft.
      reset();
    },
    [clearRoundTransition, reset],
  );

  const {
    saveStatus,
    saveError,
    retrySave,
    discardSave,
    clearSavedNotice,
  } = usePuttingSessionSave({
    gameSlug,
    courseId,
    dayNumber,
    isCompleted,
    getPayload,
    onSaveSuccess: handleSaveSuccess,
    onDiscard: closeAndResetOverlay,
  });

  const hud = useMemo(() => derivePuttingHudState(state), [state]);

  const displayedDistance = roundTransition
    ? roundTransition.distance
    : currentDistance;

  const displayedPuttLog = roundTransition
    ? roundTransition.puttLog
    : roundOutcomes;

  const displayedHud = useMemo(() => {
    if (!roundTransition) return hud;
    const advanceGuidance =
      roundTransition.kind === "complete" && saveStatus === "error"
        ? `${roundTransition.distance}ft cleared — save failed`
        : roundTransition.advanceGuidance;
    return {
      ...hud,
      puttsRemaining: 0,
      stationSecured:
        roundTransition.kind === "advance" ||
        roundTransition.kind === "complete",
      canStillAdvance: roundTransition.kind !== "repeat",
      advanceGuidance,
      stations: hud.stations.map((station) => ({
        ...station,
        status:
          roundTransition.kind === "complete"
            ? "cleared"
            : station.distance < roundTransition.distance
              ? "cleared"
              : station.distance === roundTransition.distance
                ? "current"
                : "upcoming",
      })),
    };
  }, [hud, roundTransition, saveStatus]);

  const shouldBlockNavigation =
    isOpen &&
    (hud.hasRecordedPutts ||
      saveStatus === "saving" ||
      saveStatus === "error");

  const blocker = useBlocker(
    useCallback(
      ({ currentLocation, nextLocation }) =>
        shouldBlockNavigation &&
        currentLocation.pathname !== nextLocation.pathname,
      [shouldBlockNavigation],
    ),
  );

  useEffect(() => {
    if (blocker.state === "blocked" && !shouldBlockNavigation) {
      isNavigatingAwayRef.current = true;
      blocker.proceed();
    }
  }, [blocker, shouldBlockNavigation]);

  const handleStartSession = () => {
    clearRoundTransition();
    clearSavedNotice();
    reset();
    setCompletedSession(null);
    setLastFeedback(null);
    setLiveAnnouncement(
      `Putting Ladder started at ${MIN_DISTANCE} feet. ${PUTTS_PER_ROUND} putts remaining.`,
    );
    isNavigatingAwayRef.current = false;
    setShowExitConfirm(false);
    isOpenRef.current = true;
    setIsOpen(true);
  };

  const handleRunItBack = () => {
    clearRoundTransition();
    clearSavedNotice();
    reset();
    setCompletedSession(null);
    setLastFeedback(null);
    setLiveAnnouncement(
      `New round started at ${MIN_DISTANCE} feet. ${PUTTS_PER_ROUND} putts remaining.`,
    );
  };

  const handleDoneVictory = () => {
    clearSavedNotice();
    closeAndResetOverlay();
  };

  const recordPutt = (outcome) => {
    if (
      !isPlaying ||
      completedSession !== null ||
      roundTransition !== null ||
      saveStatus === "saving" ||
      saveStatus === "error"
    ) {
      return;
    }

    const nextTaken = state.puttsTakenInRound + 1;
    const nextMakes =
      outcome === "make" ? state.puttsMadeInRound + 1 : state.puttsMadeInRound;
    const isRoundEnd = nextTaken === state.puttsPerRound;
    const seq = ++feedbackSeqRef.current;

    if (isRoundEnd) {
      const completedLog = [...roundOutcomes, outcome];
      const { nextDistance, gameComplete } = evaluateRoundOutcome({
        currentDistance: state.currentDistance,
        makes: nextMakes,
        puttsPerRound: state.puttsPerRound,
      });

      let transitionKind;
      let transitionGuidance;

      if (gameComplete) {
        transitionKind = "complete";
        transitionGuidance = `${state.currentDistance}ft cleared — saving session…`;
        triggerHaptic([25, 30, 25, 30, 50]);
        setLastFeedback({
          kind: "complete",
          message: `${state.currentDistance}ft cleared! Saving session…`,
          seq,
        });
        setLiveAnnouncement(
          `${outcome === "make" ? "Make" : "Miss"}. Cleared ${state.currentDistance} feet. Session complete, saving round.`,
        );
      } else if (nextDistance > state.currentDistance) {
        transitionKind = "advance";
        transitionGuidance = `Cleared ${state.currentDistance}ft — stepping back to ${nextDistance}ft`;
        triggerHaptic([20, 35, 35]);
        setLastFeedback({
          kind: "advance",
          message: `Cleared ${state.currentDistance}ft! Step back to ${nextDistance}ft.`,
          seq,
        });
        setLiveAnnouncement(
          `${outcome === "make" ? "Make" : "Miss"}. Cleared ${state.currentDistance} feet. Advance to ${nextDistance} feet. ${state.puttsPerRound} putts remaining.`,
        );
      } else {
        transitionKind = "repeat";
        transitionGuidance = `${nextMakes}/${state.puttsPerRound} made — repeating ${state.currentDistance}ft`;
        triggerHaptic([30, 40, 30]);
        setLastFeedback({
          kind: "repeat",
          message: `${nextMakes}/${state.puttsPerRound} at ${state.currentDistance}ft — repeat station.`,
          seq,
        });
        setLiveAnnouncement(
          `${outcome === "make" ? "Make" : "Miss"}. ${nextMakes} of ${state.puttsPerRound} made. Repeat ${state.currentDistance} feet. ${state.puttsPerRound} putts remaining.`,
        );
      }

      setRoundTransition({
        distance: state.currentDistance,
        puttLog: completedLog,
        makes: nextMakes,
        puttsPerRound: state.puttsPerRound,
        kind: transitionKind,
        nextDistance,
        advanceGuidance: transitionGuidance,
        seq,
      });

      if (!gameComplete) {
        transitionTimerRef.current = window.setTimeout(() => {
          transitionTimerRef.current = null;
          setRoundTransition(null);
        }, ROUND_TRANSITION_MS);
      }
    } else {
      const remaining = state.puttsPerRound - nextTaken;
      const requiredMakes = Math.ceil(state.puttsPerRound / 2);
      const needed = Math.max(0, requiredMakes - nextMakes);

      if (outcome === "make") {
        triggerHaptic(15);
        setLastFeedback({ kind: "make", message: "Make!", seq });
      } else {
        triggerHaptic(30);
        setLastFeedback({ kind: "miss", message: "Miss", seq });
      }

      const needNote =
        needed === 0
          ? "Station secured."
          : `${needed} more ${needed === 1 ? "make" : "makes"} needed.`;
      setLiveAnnouncement(
        `${outcome === "make" ? "Make" : "Miss"} at ${state.currentDistance} feet. ${remaining} ${remaining === 1 ? "putt" : "putts"} remaining. ${needNote}`,
      );
    }

    if (outcome === "make") {
      make();
    } else {
      miss();
    }
  };

  const handleUndo = () => {
    if (!canUndo) return;

    const { snapshot, outcome } = lastUndoable;
    const remaining = state.puttsPerRound - snapshot.puttsTakenInRound;

    clearRoundTransition();
    triggerHaptic(10);
    setLastFeedback({
      kind: "undo",
      message: `Undid ${outcome}`,
      seq: ++feedbackSeqRef.current,
    });
    setLiveAnnouncement(
      `Undid ${outcome} at ${snapshot.currentDistance} feet. ${remaining} ${remaining === 1 ? "putt" : "putts"} remaining.`,
    );
    undo();
  };

  const handleRequestExit = () => {
    if (saveStatus === "saving") return;
    setShowExitConfirm(true);
  };

  const handleCancelExit = () => {
    setShowExitConfirm(false);
    if (blocker.state === "blocked") {
      blocker.reset();
    }
  };

  const handleConfirmExit = () => {
    if (blocker.state === "blocked") {
      isNavigatingAwayRef.current = true;
      if (saveStatus === "saving") {
        closeAndResetOverlay();
      } else {
        discardSave();
      }
      blocker.proceed();
      return;
    }
    discardSave();
  };

  const exitConfirmMode =
    blocker.state === "blocked"
      ? "navigate"
      : showExitConfirm
        ? "exit"
        : null;

  return (
    <div
      data-slot="putting-launcher"
      className="flex w-full flex-col gap-5"
    >
      {practiceFocus && (
        <div
          data-slot="session-focus"
          className="flex items-start gap-3 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3.5 text-left"
        >
          <Compass
            className="mt-0.5 size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              {dayNumber !== undefined
                ? `Day ${dayNumber} Focus`
                : "Session Focus"}
            </span>
            <p className="text-sm font-semibold text-foreground">
              {practiceFocus.label}
            </p>
            {practiceFocus.cue && (
              <p className="text-sm text-muted-foreground">
                {practiceFocus.cue}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <dl
          data-slot="session-format"
          className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm"
        >
          <div className="flex flex-col">
            <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              Putters / station
            </dt>
            <dd className="font-semibold text-foreground">
              {PUTTS_PER_ROUND} Putts (Make {REQUIRED_MAKES}+ to advance)
            </dd>
          </div>
          <div className="flex flex-col">
            <dt className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              Distance range
            </dt>
            <dd className="font-semibold tabular-nums text-foreground">
              {MIN_DISTANCE}ft – {MAX_DISTANCE}ft
            </dd>
          </div>
        </dl>

        <Button
          ref={launcherRef}
          type="button"
          size="lg"
          data-slot="start-putting-session"
          onClick={handleStartSession}
          className="min-h-12 w-full shrink-0 touch-manipulation gap-2 text-base font-semibold lg:w-auto lg:px-6"
        >
          <Play className="size-4 fill-current" aria-hidden="true" />
          <span>Start Putting Session</span>
        </Button>
      </div>

      <PuttingLadderOverlay
        open={isOpen}
        isOpenRef={isOpenRef}
        isNavigatingAwayRef={isNavigatingAwayRef}
        launcherRef={launcherRef}
        dayNumber={dayNumber}
        currentDistance={displayedDistance}
        puttsPerRound={PUTTS_PER_ROUND}
        hud={displayedHud}
        roundPuttLog={displayedPuttLog}
        roundTransition={roundTransition}
        completedSession={completedSession}
        lastFeedback={lastFeedback}
        liveAnnouncement={liveAnnouncement}
        saveStatus={saveStatus}
        saveError={saveError}
        exitConfirmMode={exitConfirmMode}
        onMake={() => recordPutt("make")}
        onMiss={() => recordPutt("miss")}
        canUndo={canUndo}
        onUndo={handleUndo}
        onRequestExit={handleRequestExit}
        onCancelExit={handleCancelExit}
        onConfirmExit={handleConfirmExit}
        onRetrySave={retrySave}
        onDiscardFailedRound={discardSave}
        onRunItBack={handleRunItBack}
        onDoneVictory={handleDoneVictory}
      />
    </div>
  );
}
