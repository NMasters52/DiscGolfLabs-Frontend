import {
  AlertCircle,
  Check,
  Loader2,
  LogOut,
  RotateCcw,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useRef, type CSSProperties, type RefObject } from "react";
import { AlertDialog, Dialog } from "radix-ui";

import { Button } from "~/components/ui/button";
import { useSidebar } from "~/components/ui/sidebar";
import { useIsMobile } from "~/hooks/use-mobile";
import { cn } from "~/lib/utils";
import {
  PuttingConfettiBurst,
  PuttingDistanceCueBanner,
  PuttingStageCueBackdrop,
  PuttingVictoryScreen,
  type CompletedSessionSnapshot,
  type RoundTransitionCue,
} from "./PuttingCueBanner";
import type { PuttOutcome, PuttingHudState } from "./putting-ladder-hud";
import type { SaveStatus } from "./usePuttingSessionSave";

export interface FeedbackBanner {
  kind: "make" | "miss" | "advance" | "repeat" | "complete" | "undo";
  message: string;
  seq: number;
}

export type ExitConfirmMode = "exit" | "navigate" | null;

interface PuttingLadderOverlayProps {
  open: boolean;
  isOpenRef: RefObject<boolean>;
  isNavigatingAwayRef: RefObject<boolean>;
  launcherRef: RefObject<HTMLButtonElement | null>;
  dayNumber?: number;
  currentDistance: number;
  puttsPerRound: number;
  hud: PuttingHudState;
  roundPuttLog: readonly PuttOutcome[];
  roundTransition: RoundTransitionCue | null;
  completedSession: CompletedSessionSnapshot | null;
  lastFeedback: FeedbackBanner | null;
  liveAnnouncement: string;
  saveStatus: SaveStatus;
  saveError: string | null;
  exitConfirmMode: ExitConfirmMode;
  onMake: () => void;
  onMiss: () => void;
  canUndo: boolean;
  onUndo: () => void;
  onRequestExit: () => void;
  onCancelExit: () => void;
  onConfirmExit: () => void;
  onRetrySave: () => void;
  onDiscardFailedRound: () => void;
  onRunItBack: () => void;
  onDoneVictory: () => void;
}

const FEEDBACK_STYLES: Record<FeedbackBanner["kind"], string> = {
  make: "border-accent/40 bg-accent/15 text-foreground",
  miss: "border-destructive/40 bg-destructive/15 text-foreground",
  advance: "border-primary/40 bg-primary/15 text-foreground",
  repeat: "border-border bg-muted text-foreground",
  complete: "border-accent/40 bg-accent/15 text-foreground",
  undo: "border-border bg-muted text-muted-foreground",
};

/**
 * Full-screen mobile (`100dvh`, above bottom nav) and content-bounded desktop
 * (below the top bar and beside the sidebar) Radix Dialog overlay for Putting
 * Ladder gameplay.
 *
 * Uses `modal={isMobile}`:
 * - On mobile (< md), Radix runs full modal isolation (RemoveScroll body lock,
 *   outside pointer blocking, aria-hidden, and focus trapping).
 * - On desktop (>= md), non-modal Dialog keeps the top bar and sidebar
 *   interactive so the sidebar can collapse/expand and resize the overlay in
 *   place, while Radix FocusScope (`loop: true`) keeps Tab/Shift+Tab inside
 *   the overlay and a scoped body overflow lock prevents background scrolling.
 */
export function PuttingLadderOverlay({
  open,
  isOpenRef,
  isNavigatingAwayRef,
  launcherRef,
  dayNumber,
  currentDistance,
  puttsPerRound,
  hud,
  roundPuttLog,
  roundTransition,
  completedSession,
  lastFeedback,
  liveAnnouncement,
  saveStatus,
  saveError,
  exitConfirmMode,
  onMake,
  onMiss,
  canUndo,
  onUndo,
  onRequestExit,
  onCancelExit,
  onConfirmExit,
  onRetrySave,
  onDiscardFailedRound,
  onRunItBack,
  onDoneVictory,
}: PuttingLadderOverlayProps) {
  const isMobile = useIsMobile();
  const { state: sidebarState } = useSidebar();
  const overlayContentRef = useRef<HTMLDivElement | null>(null);
  const exitButtonRef = useRef<HTMLButtonElement | null>(null);

  // Desktop uses modal={false} so the top bar and sidebar stay interactive.
  // Lock body scroll manually on desktop while the overlay covers the lesson
  // region, compensating for classic scrollbar width to avoid horizontal shift.
  useEffect(() => {
    if (!open || isMobile) return;

    const { body, documentElement } = document;
    const previousOverflow = body.style.overflow;
    const previousPaddingRight = body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - documentElement.clientWidth;

    body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      const currentPadding = Number.parseFloat(
        window.getComputedStyle(body).paddingRight || "0",
      );
      body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
    }

    return () => {
      body.style.overflow = previousOverflow;
      body.style.paddingRight = previousPaddingRight;
    };
  }, [open, isMobile]);

  const isSaving = saveStatus === "saving";
  const isSaveError = saveStatus === "error";
  const isVictory = completedSession !== null;
  const isTransitioning = roundTransition !== null;
  const controlsDisabled = isSaving || isSaveError || isTransitioning;
  const showExitConfirm = exitConfirmMode !== null;

  // Undo stays enabled during a non-completing round transition beat so a
  // mis-tapped 5th putt can be fixed before the station changes.
  useEffect(() => {
    if (!open || !canUndo || showExitConfirm) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z") return;
      if (!(event.metaKey || event.ctrlKey) || event.shiftKey || event.altKey) {
        return;
      }
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.matches("input, textarea, select"))
      ) {
        return;
      }
      event.preventDefault();
      onUndo();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, canUndo, showExitConfirm, onUndo]);
  const isNavigationConfirm = exitConfirmMode === "navigate";
  const isSavingNavigationConfirm = isNavigationConfirm && isSaving;
  const isTransitionAdvance =
    roundTransition !== null &&
    (roundTransition.kind === "advance" || roundTransition.kind === "complete");
  const isTransitionRepeat =
    roundTransition !== null && roundTransition.kind === "repeat";

  const puttSlots = Array.from({ length: puttsPerRound }, (_, index) => {
    const outcome = roundPuttLog[index] ?? null;
    return { index, outcome };
  });

  const handleOutsideEvent = (event: Event) => {
    event.preventDefault();
  };

  const handleEscapeKeyDown = (event: KeyboardEvent) => {
    event.preventDefault();
    if (isSaving || showExitConfirm) return;
    if (isVictory) {
      onDoneVictory();
      return;
    }
    onRequestExit();
  };

  const handleDialogOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !isSaving) {
      if (isVictory) {
        onDoneVictory();
        return;
      }
      onRequestExit();
    }
  };

  const handleCloseAutoFocus = (event: Event) => {
    event.preventDefault();
    // Do not jump focus back to the launcher if modal={isMobile} toggled
    // mid-session due to a viewport resize across the md breakpoint, or if
    // the user confirmed navigating away to a different route.
    if (!isOpenRef.current && !isNavigatingAwayRef.current) {
      launcherRef.current?.focus();
    }
  };

  return (
    <>
      <Dialog.Root
        open={open}
        onOpenChange={handleDialogOpenChange}
        modal={isMobile}
      >
        <Dialog.Portal>
          {isMobile && (
            <Dialog.Overlay
              data-slot="putting-overlay-backdrop"
              className="fixed inset-0 z-50 bg-background"
            />
          )}
          <Dialog.Content
            ref={overlayContentRef}
            data-slot="putting-overlay"
            data-mode={isMobile ? "mobile" : "desktop"}
            onEscapeKeyDown={handleEscapeKeyDown}
            onPointerDownOutside={handleOutsideEvent}
            onFocusOutside={handleOutsideEvent}
            onInteractOutside={handleOutsideEvent}
            onCloseAutoFocus={handleCloseAutoFocus}
            className={cn(
              "fixed inset-0 z-50 flex h-[100dvh] flex-col overflow-hidden overscroll-none bg-background text-foreground outline-none",
              "md:top-16 md:z-[15] md:h-auto md:transition-[left] md:duration-200 md:ease-linear",
              sidebarState === "collapsed"
                ? "md:left-[3rem]"
                : "md:left-[16rem]",
            )}
          >
            <PuttingStageCueBackdrop
              transition={roundTransition}
              isVictory={isVictory}
            />
            <Dialog.Description className="sr-only">
              Putting Ladder practice session from 10 feet to 35 feet. Record
              makes and misses, track station progress, and press Escape or Exit
              to end the session.
            </Dialog.Description>

            {/* Screen-reader live region for putt outcomes and station transitions */}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              data-slot="putting-live-status"
              className="sr-only"
            >
              {liveAnnouncement}
            </div>

            {/* Top HUD Bar */}
            <header className="relative z-10 flex shrink-0 items-center justify-between gap-3 border-b border-border bg-card/85 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-xs sm:px-6">
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <Dialog.Title className="truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
                    Putting Ladder
                  </Dialog.Title>
                  {dayNumber !== undefined && (
                    <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium text-muted-foreground">
                      Day {dayNumber}
                    </span>
                  )}
                </div>
                <p
                  data-testid="session-tally"
                  className="font-mono text-xs tabular-nums text-muted-foreground"
                >
                  {isVictory
                    ? `Final: ${completedSession.summary.made}/${completedSession.summary.attempted} (${completedSession.summary.percentage}%)`
                    : `Session: ${hud.sessionMade}/${hud.sessionAttempted}${hud.sessionAttempted > 0 ? ` (${hud.sessionPercentage}%)` : ""}`}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!isVictory && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    data-slot="undo-putt"
                    onClick={onUndo}
                    disabled={!canUndo}
                    aria-label="Undo last putt"
                    aria-keyshortcuts="Control+Z Meta+Z"
                    className="min-h-11 shrink-0 cursor-pointer touch-manipulation gap-1.5 px-3 sm:px-3.5"
                  >
                    <Undo2 className="size-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Undo</span>
                  </Button>
                )}
                <Button
                  ref={exitButtonRef}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={isVictory ? onDoneVictory : onRequestExit}
                  disabled={isSaving}
                  className="min-h-11 shrink-0 touch-manipulation gap-1.5 px-3.5"
                >
                  {isVictory ? (
                    <>
                      <X className="size-4" aria-hidden="true" />
                      <span>Close</span>
                    </>
                  ) : (
                    <>
                      <LogOut className="size-4" aria-hidden="true" />
                      <span>Exit</span>
                    </>
                  )}
                </Button>
              </div>
            </header>

            {/* Scrollable Play Area (stays centered on tall screens, scrolls safely on short landscape screens) */}
            <div className="relative z-10 flex flex-1 flex-col overflow-y-auto overscroll-none px-4 py-4 sm:px-6 sm:py-6">
              {isVictory ? (
                <PuttingVictoryScreen completedSession={completedSession} />
              ) : (
              <div className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-between gap-5">
                {/* 10ft -> 35ft Station Ladder */}
                <section aria-label="Putting ladder stations">
                  <ol
                    data-slot="station-ladder"
                    className="grid grid-cols-6 gap-1.5 sm:gap-2"
                  >
                    {hud.stations.map((station) => (
                      <li
                        key={station.distance}
                        data-station={station.distance}
                        data-station-status={station.status}
                        aria-current={
                          station.status === "current" ? "step" : undefined
                        }
                        className={cn(
                          "flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1 py-2 text-center transition-colors",
                          station.status === "cleared" &&
                            "border-accent/40 bg-accent/10 text-foreground",
                          station.status === "current" &&
                            "border-primary bg-primary/15 text-foreground ring-2 ring-primary/40",
                          station.status === "upcoming" &&
                            "border-border bg-muted/40 text-muted-foreground",
                        )}
                      >
                        <span className="font-mono text-xs font-semibold tabular-nums sm:text-sm">
                          {station.distance}ft
                        </span>
                        <span className="font-mono text-[10px] leading-none tabular-nums text-muted-foreground">
                          {station.status === "cleared" ? (
                            <span className="inline-flex items-center gap-0.5 text-accent">
                              <Check className="size-3" aria-hidden="true" />
                              {station.attempted > 0
                                ? `${station.made}/${station.attempted}`
                                : "Done"}
                            </span>
                          ) : station.attempted > 0 ? (
                            `${station.made}/${station.attempted}`
                          ) : (
                            "—"
                          )}
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>

                {/* Center Focus Readout */}
                <div className="flex flex-1 flex-col items-center justify-center gap-5 py-2 text-center">
                  {/* Distance + Round Summary */}
                  <div className="relative flex flex-col items-center gap-1 px-6 py-2">
                    <PuttingConfettiBurst
                      active={isTransitionAdvance}
                      seq={roundTransition?.seq ?? 0}
                    />

                    <span className="font-mono text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                      Current Distance
                    </span>
                    <p
                      key={
                        roundTransition
                          ? `dist-${roundTransition.seq}`
                          : `dist-${currentDistance}`
                      }
                      data-testid="current-distance-value"
                      className={cn(
                        "text-6xl font-bold leading-none tracking-tight tabular-nums text-foreground transition-colors sm:text-7xl",
                        isTransitionAdvance &&
                          "cue-duo-pop text-[#46a302] dark:text-[#58cc02]",
                      )}
                    >
                      {currentDistance}ft
                    </p>
                  </div>

                  {/* 5-Putt Round Slots */}
                  <div
                    aria-label={`Current round: ${hud.puttsRemaining} putts remaining`}
                    className="flex flex-col items-center gap-2.5"
                  >
                    <div
                      key={
                        isTransitionRepeat && roundTransition
                          ? `slots-repeat-${roundTransition.seq}`
                          : "slots"
                      }
                      data-slot="round-putt-slots"
                      className={cn(
                        "flex items-center gap-2.5 rounded-full px-2 py-1",
                        isTransitionRepeat && "cue-wobble",
                      )}
                    >
                      {puttSlots.map(({ index, outcome }) => (
                        <span
                          key={index}
                          data-putt-slot={index + 1}
                          data-outcome={outcome ?? "pending"}
                          aria-label={`Putt ${index + 1}: ${outcome ?? "remaining"}`}
                          style={
                            isTransitionAdvance
                              ? ({
                                  animationDelay: `${index * 90}ms`,
                                } as CSSProperties)
                              : undefined
                          }
                          className={cn(
                            "flex size-9 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors sm:size-10",
                            isTransitionAdvance && "cue-bubble-wave",
                            outcome === "make" &&
                              "border-accent bg-accent text-accent-foreground",
                            outcome === "miss" &&
                              "border-destructive bg-destructive text-destructive-foreground",
                            outcome === null &&
                              "border-border bg-card text-muted-foreground",
                          )}
                        >
                          {outcome === "make" ? (
                            <Check className="size-4" aria-hidden="true" />
                          ) : outcome === "miss" ? (
                            <X className="size-4" aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </span>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-sm">
                      <span className="font-mono tabular-nums text-muted-foreground">
                        Putts left:{" "}
                        <strong
                          data-testid="putts-remaining-value"
                          className="font-semibold text-foreground"
                        >
                          {hud.puttsRemaining}
                        </strong>
                      </span>
                      <span
                        aria-hidden="true"
                        className="text-muted-foreground/50"
                      >
                        ·
                      </span>
                      <span
                        data-testid="makes-needed-value"
                        className={cn(
                          "font-medium",
                          hud.stationSecured
                            ? "text-accent"
                            : !hud.canStillAdvance
                              ? "text-muted-foreground"
                              : "text-foreground",
                        )}
                      >
                        {hud.advanceGuidance}
                      </span>
                    </div>
                  </div>

                  {/* Fixed-height transient Make/Miss + Distance-Completion Cue slot (avoids layout jump) */}
                  <div className="flex min-h-16 w-full items-center justify-center">
                    {roundTransition && !isSaving && !isSaveError ? (
                      <PuttingDistanceCueBanner transition={roundTransition} />
                    ) : (
                      lastFeedback &&
                      !isSaving &&
                      !isSaveError && (
                        <div
                          key={lastFeedback.seq}
                          data-slot="putt-feedback"
                          data-feedback-kind={lastFeedback.kind}
                          className={cn(
                            "inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-semibold",
                            FEEDBACK_STYLES[lastFeedback.kind],
                          )}
                        >
                          {lastFeedback.message}
                        </div>
                      )
                    )}
                  </div>

                  {/* Saving & Error Recovery States */}
                  {isSaving && (
                    <div
                      role="status"
                      aria-live="polite"
                      data-state="saving"
                      className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/70 px-4 py-2 text-sm font-medium text-foreground"
                    >
                      <Loader2
                        className="size-4 animate-spin text-primary"
                        aria-hidden="true"
                      />
                      <span>Saving your round…</span>
                    </div>
                  )}

                  {isSaveError && (
                    <div
                      role="alert"
                      data-state="save-error"
                      className="flex w-full max-w-md flex-col gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3.5 text-left"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle
                          className="mt-0.5 size-4 shrink-0 text-destructive"
                          aria-hidden="true"
                        />
                        <div className="flex flex-col gap-0.5">
                          <p className="text-sm font-semibold text-foreground">
                            Could not save this round
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {saveError}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          className="min-h-11 touch-manipulation"
                          onClick={onRetrySave}
                        >
                          <RotateCcw className="size-4" aria-hidden="true" />
                          Retry save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-11 touch-manipulation"
                          onClick={onDiscardFailedRound}
                        >
                          Discard round
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              )}
            </div>

            {/* Bottom Thumb-Zone Action Controls */}
            <footer className="relative z-10 shrink-0 border-t border-border bg-card/85 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-xs sm:px-6 sm:py-4">
              {isVictory ? (
                <div className="mx-auto grid w-full max-w-xl grid-cols-2 gap-3 sm:gap-4">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={onDoneVictory}
                    className="min-h-14 touch-manipulation gap-2 rounded-xl text-base font-semibold sm:min-h-16 sm:text-lg"
                  >
                    <Check className="size-5" aria-hidden="true" />
                    <span>Done</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={onRunItBack}
                    className="min-h-14 touch-manipulation gap-2 rounded-xl bg-[#58cc02] text-base font-bold text-white shadow-sm hover:bg-[#4cb502] active:scale-[0.98] sm:min-h-16 sm:text-lg"
                  >
                    <RotateCcw className="size-5" aria-hidden="true" />
                    <span>Run It Back</span>
                  </Button>
                </div>
              ) : (
                <div className="mx-auto grid w-full max-w-xl grid-cols-2 gap-3 sm:gap-4">
                  <Button
                    type="button"
                    onClick={onMake}
                    disabled={controlsDisabled}
                    className="min-h-16 touch-manipulation gap-2 rounded-xl text-lg font-semibold shadow-sm transition-transform active:scale-[0.98] sm:min-h-20 sm:text-xl"
                  >
                    <Check className="size-6" aria-hidden="true" />
                    <span>Make</span>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={onMiss}
                    disabled={controlsDisabled}
                    className="min-h-16 touch-manipulation gap-2 rounded-xl text-lg font-semibold shadow-sm transition-transform active:scale-[0.98] sm:min-h-20 sm:text-xl"
                  >
                    <X className="size-6" aria-hidden="true" />
                    <span>Miss</span>
                  </Button>
                </div>
              )}
            </footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* End Session / Navigation Leave Confirmation Prompt */}
      <AlertDialog.Root
        open={showExitConfirm}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onCancelExit();
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[60] bg-black/60" />
          <AlertDialog.Content
            data-slot="exit-confirm-dialog"
            data-confirm-mode={exitConfirmMode ?? "none"}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!isOpenRef.current) {
                if (!isNavigatingAwayRef.current) {
                  launcherRef.current?.focus();
                }
                return;
              }
              if (exitButtonRef.current && !exitButtonRef.current.disabled) {
                exitButtonRef.current.focus();
              } else {
                overlayContentRef.current?.focus();
              }
            }}
            className="fixed top-1/2 left-1/2 z-[60] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground shadow-lg outline-none sm:p-6"
          >
            <div className="flex flex-col gap-1.5">
              <AlertDialog.Title className="text-lg font-semibold text-foreground">
                {isSavingNavigationConfirm
                  ? "Saving your round"
                  : isNavigationConfirm
                    ? "Leave putting session?"
                    : "End session?"}
              </AlertDialog.Title>
              <AlertDialog.Description className="text-sm text-muted-foreground">
                {isSavingNavigationConfirm
                  ? "Your completed round is still saving. Stay here to see your results, or leave while it finishes in the background."
                  : isNavigationConfirm
                    ? isSaveError
                      ? "This completed round has not been saved yet. Navigating to a different page will discard it without saving."
                      : "Navigating to a different page will discard your current round and your progress will be lost."
                    : isSaveError
                      ? "This completed round has not been saved yet. Ending the session will discard it without saving."
                      : hud.hasRecordedPutts
                        ? "Your progress in this round will be discarded and will not be saved."
                        : "Leave this putting session?"}
              </AlertDialog.Description>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <AlertDialog.Cancel asChild>
                <Button
                  type="button"
                  variant={isSavingNavigationConfirm ? "default" : "outline"}
                  className="min-h-11 touch-manipulation"
                >
                  {isSavingNavigationConfirm ? "Wait here" : "Keep putting"}
                </Button>
              </AlertDialog.Cancel>
              <AlertDialog.Action asChild>
                <Button
                  type="button"
                  variant={isSavingNavigationConfirm ? "outline" : "destructive"}
                  onClick={onConfirmExit}
                  className="min-h-11 touch-manipulation"
                >
                  {isSavingNavigationConfirm
                    ? "Leave page"
                    : isNavigationConfirm
                      ? "Leave & discard"
                      : "End session"}
                </Button>
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
