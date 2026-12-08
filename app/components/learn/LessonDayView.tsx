import { CheckCircle2, Target } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";

import { AppPageFrame } from "~/components/app/AppPageFrame";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Button } from "~/components/ui/button";
import { Progress } from "~/components/ui/progress";
import { Separator } from "~/components/ui/separator";
import { cn } from "~/lib/utils";
import {
  LESSON_DAY_STATUS_LABELS,
  type LessonDayIndicatorStatus,
  type LessonDayStatus,
  type LessonDayViewModel,
} from "./lesson-day-view-model";
import {
  formatTimestamp,
  getActiveTranscriptSegment,
} from "./lesson-media-fixtures";
import { LessonVideoPlayer, type PlaybackRate } from "./LessonVideoPlayer";

interface LessonDayViewProps {
  viewModel: LessonDayViewModel;
  onComplete: () => void;
  isPending: boolean;
  /** Rendered as an inline alert under the completion controls. */
  errorMessage: string | null;
  /**
   * The practice game and progress summary arrive as slots so this typed
   * view never has to import the untyped (.jsx) game components directly —
   * the route wires them, this view only positions them.
   */
  gameSlot: ReactNode;
  progressSlot: ReactNode;
}

const PLAYBACK_RATES: PlaybackRate[] = [1, 1.25, 1.5];

const DAY_INDICATOR_CLASSES: Record<LessonDayIndicatorStatus, string> = {
  "completed-with-practice": "progress-completed-with-practice",
  "lesson-completed": "bg-primary text-primary-foreground",
  "in-progress": "progress-in-progress",
  "not-started": "progress-not-started",
  unknown: "progress-unknown",
};

const HEADER_STATUS_CLASSES: Record<LessonDayStatus, string> = {
  "completed-with-practice": "border-transparent progress-completed-with-practice",
  "lesson-completed":
    "border-primary/30 bg-primary/10 text-progress-completed-foreground dark:bg-primary/15",
  "in-progress":
    "border-progress-in-progress/60 bg-progress-in-progress/15 text-progress-in-progress-foreground dark:border-progress-in-progress/45 dark:bg-progress-in-progress/15",
  "not-started":
    "border-border bg-white text-foreground dark:border-foreground/50 dark:bg-transparent dark:text-muted-foreground",
};

const PROGRESS_LEGEND_ORDER: readonly LessonDayStatus[] = [
  "completed-with-practice",
  "lesson-completed",
  "in-progress",
  "not-started",
];

export function LessonDayView({
  viewModel,
  onComplete,
  isPending,
  errorMessage,
  gameSlot,
  progressSlot,
}: LessonDayViewProps) {
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(1);
  const [isMuted, setIsMuted] = useState(false);
  const [seekAnnouncement, setSeekAnnouncement] = useState<string | null>(null);

  useEffect(() => {
    setCurrentTime(0);
    setIsPlaying(false);
    setSeekAnnouncement(null);
  }, [viewModel.dayNumber]);

  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setCurrentTime((previous) => {
        const next = previous + playbackRate;
        if (next >= viewModel.media.durationSeconds) {
          setIsPlaying(false);
          return viewModel.media.durationSeconds;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, playbackRate, viewModel.media.durationSeconds]);

  const activeSegment = getActiveTranscriptSegment(
    viewModel.media.transcript,
    currentTime,
  );

  const handleSeek = (seconds: number, fromTranscript = false) => {
    const clamped = Math.max(
      0,
      Math.min(seconds, viewModel.media.durationSeconds),
    );
    setCurrentTime(clamped);
    if (fromTranscript) {
      setSeekAnnouncement(`Jumped to ${formatTimestamp(clamped)}`);
    }
  };

  const handleCycleRate = () => {
    const currentIndex = PLAYBACK_RATES.indexOf(playbackRate);
    const nextRate = PLAYBACK_RATES[(currentIndex + 1) % PLAYBACK_RATES.length];
    setPlaybackRate(nextRate);
  };

  return (
    <AppPageFrame
      className="pb-12 sm:p-6 lg:p-8"
      contentClassName="flex max-w-4xl flex-col gap-7 sm:gap-8"
    >
      {/* 1. Header: cardless editorial masthead */}
      <header
        data-state="lesson-header"
        className="mb-5 flex flex-col gap-3 sm:mb-8"
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary">
            {viewModel.eyebrow} · Day {viewModel.dayNumber} of{" "}
            {viewModel.totalDays}
          </p>
          <span
            data-slot="lesson-status"
            data-status={viewModel.dayStatus}
            className={cn(
              "inline-flex items-center justify-center rounded-full border px-2.5 py-1 font-mono text-[11px] font-semibold uppercase leading-none tracking-[0.12em]",
              HEADER_STATUS_CLASSES[viewModel.dayStatus],
            )}
          >
            <span className="-mr-[0.12em]">
              {LESSON_DAY_STATUS_LABELS[viewModel.dayStatus]}
            </span>
          </span>
        </div>
        <h1 className="text-balance text-3xl font-semibold leading-[1.12] tracking-[-0.025em] text-foreground sm:text-[2.5rem]">
          {viewModel.heading}
        </h1>
      </header>

      {/* 2. Video: structured classroom player */}
      <LessonVideoPlayer
        lessonTitle={viewModel.lessonTitle}
        dayNumber={viewModel.dayNumber}
        media={viewModel.media}
        activeSegment={activeSegment}
        currentTime={currentTime}
        isPlaying={isPlaying}
        playbackRate={playbackRate}
        isMuted={isMuted}
        seekAnnouncement={seekAnnouncement}
        onTogglePlay={() => setIsPlaying((prev) => !prev)}
        onSeek={(seconds) => handleSeek(seconds, false)}
        onCycleRate={handleCycleRate}
        onToggleMute={() => setIsMuted((prev) => !prev)}
      />

      {/* 3. Video description: guided lesson overview */}
      <section
        aria-label="Lesson overview"
        data-state="lesson-description"
        className="flex flex-col gap-3"
      >
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Lesson Summary
        </h2>
        <p className="max-w-prose text-base leading-relaxed text-foreground">
          {viewModel.description}
        </p>
        <Separator className="mt-1" />
      </section>

      {/* 4. Transcript: interactive chapter guide */}
      <section
        aria-label="Interactive transcript"
        data-state="lesson-transcript"
        className="rounded-xl border border-border bg-card px-4"
      >
        <Accordion type="single" collapsible>
          <AccordionItem value="transcript" className="border-b-0">
            <AccordionTrigger className="py-3.5 hover:no-underline">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-sm font-semibold text-foreground">
                  Interactive transcript
                </span>
                <span className="text-xs text-muted-foreground">
                  Click any timestamp to jump ({viewModel.media.transcript.length} cues)
                </span>
              </div>
            </AccordionTrigger>
            <AccordionContent className="pb-4">
              <ol className="flex flex-col gap-2.5 border-t border-border pt-3">
                {viewModel.media.transcript.map((segment) => {
                  const isActive = activeSegment?.id === segment.id;
                  return (
                    <li
                      key={segment.id}
                      data-active={isActive ? "true" : "false"}
                      className={cn(
                        "flex flex-col gap-1.5 rounded-lg border border-transparent px-3 py-2.5 transition-colors sm:flex-row sm:items-start sm:gap-3",
                        isActive
                          ? "border-l-2 border-l-primary bg-primary/10"
                          : "hover:bg-muted/50",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => handleSeek(segment.startSeconds, true)}
                        aria-current={isActive ? "true" : undefined}
                        className={cn(
                          "w-fit shrink-0 rounded-md px-2 py-1 font-mono text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : "bg-secondary text-secondary-foreground hover:bg-primary/20",
                        )}
                      >
                        {segment.timestampLabel}
                      </button>
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <p className="text-sm font-semibold text-foreground">
                          {segment.heading}
                        </p>
                        <p className="text-sm leading-relaxed text-muted-foreground">
                          {segment.text}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>

      {/* 5. Practice: guided putting ladder bay */}
      <section
        aria-labelledby="classroom-practice-heading"
        data-state="lesson-practice"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Target className="size-4 text-primary" aria-hidden="true" />
            <h2
              id="classroom-practice-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Putting ladder
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Five putts per round. Make at least three and the basket steps
            back 5ft, from 10ft up to 35ft.
          </p>
        </div>

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="h-1 w-full bg-primary" aria-hidden="true" />
          <div className="p-5 sm:p-6">{gameSlot}</div>
        </div>
      </section>

      {/* 6. Progress report: workbook momentum + latest session */}
      <section
        aria-labelledby="classroom-progress-heading"
        data-state="lesson-progress"
        className="flex flex-col gap-3"
      >
        <h2
          id="classroom-progress-heading"
          className="text-lg font-semibold tracking-tight text-foreground"
        >
          Progress Report
        </h2>

        <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-6">
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <p className="font-medium text-foreground">
                <span className="font-mono font-semibold tabular-nums">
                  {viewModel.progress.completedDays} of{" "}
                  {viewModel.progress.totalDays}
                </span>{" "}
                days completed
              </p>
              <p className="font-mono text-xs font-medium tabular-nums text-muted-foreground">
                {viewModel.progress.activeDay !== null
                  ? `Current day: Day ${viewModel.progress.activeDay}`
                  : "Current day: Course complete"}
                {" · "}
                <span className="font-semibold text-foreground">
                  {viewModel.progress.percent}%
                </span>
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <ol
                aria-label="Daily progress and practice indicators"
                data-slot="day-indicators"
                className="grid gap-1.5"
                style={{
                  gridTemplateColumns: `repeat(${viewModel.progress.totalDays}, minmax(0, 1fr))`,
                }}
              >
                {viewModel.progress.dayIndicators.map((indicator) => (
                  <li
                    key={indicator.dayNumber}
                    data-day={indicator.dayNumber}
                    data-status={indicator.status}
                    aria-label={indicator.ariaLabel}
                    title={indicator.ariaLabel}
                    className={cn(
                      "flex h-7 items-center justify-center gap-0.5 rounded-full px-1.5 font-mono text-[10px] font-semibold leading-none tracking-tight whitespace-nowrap transition-colors sm:text-[11px]",
                      DAY_INDICATOR_CLASSES[indicator.status],
                    )}
                  >
                    <span data-slot="indicator-label" aria-hidden="true">
                      <span className="max-sm:hidden">Day </span>{indicator.dayNumber}
                    </span>
                    {indicator.status === "completed-with-practice" && (
                      <span aria-hidden="true">✓</span>
                    )}
                    <span className="sr-only">{indicator.ariaLabel}</span>
                  </li>
                ))}
              </ol>

              <ul
                aria-label="Progress indicator legend"
                data-slot="day-indicators-legend"
                className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-muted-foreground"
              >
                {PROGRESS_LEGEND_ORDER.map((status) => (
                  <li
                    key={status}
                    data-status={status}
                    className="inline-flex items-center gap-1.5"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "inline-flex size-3.5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold leading-none",
                        DAY_INDICATOR_CLASSES[status],
                      )}
                    >
                      {status === "completed-with-practice" ? "✓" : null}
                    </span>{" "}
                    <span>{LESSON_DAY_STATUS_LABELS[status]}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Progress
              value={viewModel.progress.percent}
              aria-label="Course progress"
              className="sr-only"
            />
          </div>

          <Separator className="-mt-2" />

          {progressSlot}
        </div>
      </section>

      {/* 7. Completion: milestone sign-off band */}
      <section
        aria-label="Day milestone"
        data-state="lesson-completion"
        className={cn(
          "flex flex-col gap-4 rounded-xl border p-4 sm:p-5",
          viewModel.dayState === "completed"
            ? "border-accent/40 bg-accent/10"
            : "border-primary/30 bg-primary/5",
        )}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className={cn(
                "mt-0.5 size-5 shrink-0",
                viewModel.dayState === "completed"
                  ? "text-accent"
                  : "text-primary",
              )}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <p className="text-sm font-semibold text-foreground">
                {viewModel.canComplete
                  ? `Finish Day ${viewModel.dayNumber} to unlock the next lesson.`
                  : `Day ${viewModel.dayNumber} completed.`}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {viewModel.canComplete ? (
              <Button
                className="min-h-11 sm:min-w-40"
                onClick={onComplete}
                disabled={isPending}
                aria-busy={isPending || undefined}
                data-state={isPending ? "completing" : "idle"}
              >
                {isPending ? "Completing…" : "Complete Day"}
              </Button>
            ) : (
              <Button
                variant="outline"
                className="min-h-11 sm:min-w-40"
                disabled
                data-state="completed"
              >
                Completed ✓
              </Button>
            )}
            {viewModel.continueCta && (
              <Button asChild className="min-h-11" data-state="continue-day">
                <Link to={viewModel.continueCta.href}>
                  {viewModel.continueCta.label}
                </Link>
              </Button>
            )}
          </div>
        </div>

        {errorMessage && (
          <p
            role="alert"
            data-state="completeError"
            className="text-sm font-medium text-destructive"
          >
            {errorMessage}
          </p>
        )}
      </section>
    </AppPageFrame>
  );
}
