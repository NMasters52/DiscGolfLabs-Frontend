import { CheckCircle2, RefreshCw, Sparkles, Target, Trophy } from "lucide-react";
import type { CSSProperties } from "react";

import { cn } from "~/lib/utils";
import {
  findNextFocus,
  LADDER_DISTANCES,
  type DistanceStat,
} from "./putting-progress-summary";
import type {
  GameSessionPayload,
  SavedSessionSummary,
} from "./usePuttingSessionSave";

export interface CompletedSessionSnapshot {
  summary: SavedSessionSummary;
  payload: GameSessionPayload;
  seq: number;
}

export interface RoundTransitionCue {
  distance: number;
  nextDistance: number;
  makes: number;
  puttsPerRound: number;
  kind: "advance" | "repeat" | "complete";
  advanceGuidance: string;
  seq: number;
}

const CONFETTI_BURST: readonly {
  tx: string;
  ty: string;
  color: string;
  size: string;
  delay: string;
}[] = [
  { tx: "-84px", ty: "-52px", color: "#58cc02", size: "size-2.5", delay: "0ms" },
  { tx: "-56px", ty: "-74px", color: "#ffc800", size: "size-2", delay: "40ms" },
  { tx: "-22px", ty: "-82px", color: "#1cb0f6", size: "size-2.5", delay: "20ms" },
  { tx: "22px", ty: "-82px", color: "#58cc02", size: "size-2", delay: "60ms" },
  { tx: "58px", ty: "-72px", color: "#ff9600", size: "size-2.5", delay: "30ms" },
  { tx: "86px", ty: "-50px", color: "#1cb0f6", size: "size-2", delay: "50ms" },
  { tx: "-92px", ty: "-10px", color: "#ffc800", size: "size-2", delay: "70ms" },
  { tx: "92px", ty: "-12px", color: "#58cc02", size: "size-2.5", delay: "10ms" },
];

/**
 * Full-overlay atmospheric glow rendered during the post-5th-putt beat:
 * emerald wash on moving up / completing, warm amber wash on repeating.
 */
export function PuttingStageCueBackdrop({
  transition,
  isVictory = false,
}: {
  transition: RoundTransitionCue | null;
  isVictory?: boolean;
}) {
  if (!transition && !isVictory) return null;

  const isAdvance =
    isVictory ||
    transition?.kind === "advance" ||
    transition?.kind === "complete";

  return (
    <div
      key={isVictory ? "cue-bg-victory" : `cue-bg-${transition?.seq ?? 0}`}
      aria-hidden="true"
      data-slot="cue-stage-effect"
      data-cue-kind={isVictory ? "complete" : transition?.kind}
      className={cn(
        "pointer-events-none absolute inset-0 z-0 transition-opacity",
        isAdvance
          ? "bg-gradient-to-b from-[#58cc02]/16 via-transparent to-[#58cc02]/14 shadow-[inset_0_0_0_4px_rgba(88,204,2,0.45)]"
          : "bg-gradient-to-b from-[#ff9600]/14 via-transparent to-[#ff9600]/12 shadow-[inset_0_0_0_4px_rgba(255,150,0,0.42)]",
      )}
    />
  );
}

/**
 * Lightweight radial confetti burst around the hero distance readout when
 * clearing a station.
 */
export function PuttingConfettiBurst({
  active,
  seq,
}: {
  active: boolean;
  seq: number;
}) {
  if (!active) return null;

  return (
    <div
      key={`confetti-${seq}`}
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 left-1/2 z-10"
    >
      {CONFETTI_BURST.map((dot, index) => (
        <span
          key={index}
          className={cn("cue-confetti-dot absolute rounded-full", dot.size)}
          style={
            {
              backgroundColor: dot.color,
              animationDelay: dot.delay,
              "--tx": dot.tx,
              "--ty": dot.ty,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

/**
 * Distance-completion banner rendered during the 2-second post-5th-putt beat.
 */
export function PuttingDistanceCueBanner({
  transition,
}: {
  transition: RoundTransitionCue;
}) {
  const isComplete = transition.kind === "complete";
  const isAdvance = transition.kind === "advance" || isComplete;

  return (
    <div
      key={`cue-banner-${transition.seq}`}
      data-slot="distance-cue-banner"
      data-cue-kind={transition.kind}
      className={cn(
        "cue-duo-pop flex w-full max-w-md items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left shadow-md",
        isAdvance
          ? "border-[#46a302] bg-[#58cc02] text-white"
          : "border-[#d97706] bg-[#fff4d6] text-[#78350f] dark:border-[#f59e0b] dark:bg-[#452a06] dark:text-[#fef3c7]",
      )}
    >
      <div
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-xl",
          isAdvance
            ? "bg-white/20 text-white"
            : "bg-[#f59e0b]/25 text-[#b45309] dark:text-[#fbbf24]",
        )}
      >
        {isComplete ? (
          <Trophy className="size-5" aria-hidden="true" />
        ) : isAdvance ? (
          <Sparkles className="size-5" aria-hidden="true" />
        ) : (
          <RefreshCw className="size-5" aria-hidden="true" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-extrabold tracking-tight">
          {isComplete
            ? "Ladder Cleared! Saving round…"
            : isAdvance
              ? `Level up! ${transition.distance}ft → ${transition.nextDistance}ft`
              : `Almost! Run ${transition.distance}ft back`}
        </span>
        <span
          className={cn(
            "text-xs font-medium",
            isAdvance ? "text-white/90" : "opacity-85",
          )}
        >
          {isComplete
            ? `${transition.makes}/${transition.puttsPerRound} at ${transition.distance}ft — nice finish!`
            : isAdvance
              ? `${transition.makes}/${transition.puttsPerRound} made · Step back 5ft`
              : `${transition.makes}/${transition.puttsPerRound} made · Need 3 to advance`}
        </span>
      </div>
    </div>
  );
}

function formatSessionDuration(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

/**
 * Duolingo-style post-round victory summary rendered inside the overlay once
 * clearing 35ft saves successfully. Keeps the lesson page launcher clean and
 * lets players jump straight into another round or return to the report.
 */
export function PuttingVictoryScreen({
  completedSession,
}: {
  completedSession: CompletedSessionSnapshot;
}) {
  const { summary, payload, seq } = completedSession;

  const distanceStats: Record<string, DistanceStat> = {};
  for (const distance of LADDER_DISTANCES) {
    const raw = payload.madeByDistance?.[String(distance)];
    if (raw && raw.attempted > 0) {
      distanceStats[String(distance)] = {
        made: raw.made,
        attempted: raw.attempted,
        percentage: Number(((raw.made / raw.attempted) * 100).toFixed(1)),
      };
    }
  }

  const focus = findNextFocus({ distanceStats });
  const focusPct = focus ? Math.round(focus.stat.percentage) : 0;
  const durationLabel = formatSessionDuration(payload.durationSeconds);

  return (
    <div
      data-slot="victory-screen"
      className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 py-4 text-center"
    >
      {/* Celebratory trophy + confetti burst */}
      <div className="relative flex flex-col items-center gap-3">
        <PuttingConfettiBurst active seq={seq} />
        <div className="cue-duo-pop flex size-16 items-center justify-center rounded-2xl border-2 border-[#46a302] bg-[#58cc02] text-white shadow-md sm:size-20">
          <Trophy className="size-8 sm:size-10" aria-hidden="true" />
        </div>
        <div className="flex flex-col items-center gap-1">
          <h3 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Ladder Cleared!
          </h3>
          <p className="text-3xl font-bold tabular-nums text-[#46a302] dark:text-[#58cc02] sm:text-4xl">
            {summary.made}/{summary.attempted}{" "}
            <span className="text-xl font-semibold sm:text-2xl">
              ({summary.percentage}%)
            </span>
          </p>
        </div>
      </div>

      {/* Confirmed save status pill (preserves WCAG AA gradient pill contract) */}
      <div
        role="status"
        aria-live="polite"
        data-state="save-success"
        className="flex flex-col items-center gap-1.5"
      >
        <div className="save-success-pill inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold shadow-sm">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          <span>
            Round saved · {summary.made}/{summary.attempted} (
            {summary.percentage}%)
          </span>
        </div>
        <p className="text-xs text-muted-foreground">
          {payload.dayNumber != null
            ? "Progress report updated"
            : "Stats & session history updated"}
          {durationLabel ? ` · ${durationLabel}` : ""}
        </p>
      </div>

      {/* 6-station breakdown */}
      <div className="grid w-full grid-cols-3 gap-2 sm:grid-cols-6">
        {LADDER_DISTANCES.map((distance) => {
          const stat = distanceStats[String(distance)] ?? null;
          const pct = stat ? Math.round(stat.percentage) : null;
          const isWeakFocus =
            focus !== null && !focus.allCleared && focus.distance === distance;

          return (
            <div
              key={distance}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl border px-2 py-2.5 text-center",
                stat === null
                  ? "border-border bg-muted/40 text-muted-foreground"
                  : pct !== null && pct >= 80
                    ? "border-accent/40 bg-accent/10 text-foreground"
                    : pct !== null && pct >= 60
                      ? "border-primary/30 bg-primary/10 text-foreground"
                      : "border-destructive/40 bg-destructive/10 text-foreground",
                isWeakFocus && "ring-2 ring-destructive/40",
              )}
            >
              <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                {distance}ft
              </span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {stat ? `${stat.made}/${stat.attempted}` : "—"}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {pct !== null ? `${pct}%` : "—"}
              </span>
            </div>
          );
        })}
      </div>

      {/* Quick coaching takeaway */}
      {focus && (
        <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-xs font-medium text-foreground shadow-xs">
          <Target className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            {!focus.allCleared
              ? `Next focus: ${focus.distance}ft (${focus.stat.made}/${focus.stat.attempted} · ${focusPct}%)`
              : focusPct === 100
                ? "Clean sweep across every station!"
                : `Strongest climb · sharpen ${focus.distance}ft (${focusPct}%)`}
          </span>
        </div>
      )}
    </div>
  );
}
