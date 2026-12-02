import { CheckCircle2, Clock, Target } from "lucide-react";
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
import type { LessonDayViewModel } from "./lesson-day-view-model";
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

  const dayNumbers = Array.from(
    { length: viewModel.totalDays },
    (_, index) => index + 1,
  );

  return (
    <AppPageFrame
      className="pb-12 sm:p-6 lg:p-8"
      contentClassName="flex max-w-4xl flex-col gap-7 sm:gap-8"
    >
      {/* 1. Header: cardless editorial masthead */}
      <header data-state="lesson-header" className="flex flex-col gap-3">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.2em] text-primary">
          {viewModel.eyebrow} · Day {viewModel.dayNumber} of{" "}
          {viewModel.totalDays} ·{" "}
          {viewModel.dayState === "completed" ? "Completed" : "Current"}
        </p>
        <h1 className="text-balance text-3xl font-semibold leading-[1.12] tracking-[-0.025em] text-foreground sm:text-[2.5rem]">
          {viewModel.heading}
        </h1>
        <div className="mt-1 h-0.5 w-12 bg-primary" aria-hidden="true" />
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Lesson Summary
          </h2>
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium tabular-nums text-foreground">
            <Clock className="size-3.5 text-primary" aria-hidden="true" />
            {viewModel.media.durationLabel} video
          </span>
        </div>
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

      {/* 5. Progress report: workbook momentum + latest session */}
      <section
        aria-labelledby="classroom-progress-heading"
        data-state="lesson-progress"
        className="flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Step 2 · Progress
            </p>
            <h2
              id="classroom-progress-heading"
              className="text-lg font-semibold tracking-tight text-foreground"
            >
              Your Putting Progress
            </h2>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
            {viewModel.progress.percent}%
          </span>
        </div>

        <div className="flex flex-col gap-5 rounded-xl border border-border bg-card p-4 sm:p-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <p className="font-medium text-foreground">
                <span className="font-mono font-semibold tabular-nums">
                  {viewModel.progress.completedDays} of{" "}
                  {viewModel.progress.totalDays}
                </span>{" "}
                days completed
              </p>
              <p className="font-mono text-xs font-medium text-muted-foreground">
                {viewModel.progress.activeDay !== null
                  ? `Current day: Day ${viewModel.progress.activeDay}`
                  : "Current day: Course complete"}
              </p>
            </div>

            <div
              aria-hidden="true"
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${viewModel.progress.totalDays}, minmax(0, 1fr))`,
              }}
            >
              {dayNumbers.map((num) => {
                const isDone = num <= viewModel.progress.completedDays;
                const isCurrent = num === viewModel.progress.activeDay;
                return (
                  <div
                    key={num}
                    className={cn(
                      "h-2 rounded-full transition-colors",
                      isDone
                        ? "bg-accent"
                        : isCurrent
                          ? "bg-primary"
                          : "bg-muted",
                    )}
                  />
                );
              })}
            </div>

            <Progress
              value={viewModel.progress.percent}
              aria-label="Course progress"
              className="sr-only"
            />
          </div>

          <Separator />

          {progressSlot}
        </div>
      </section>

      {/* 6. Practice: guided putting ladder bay */}
      <section
        aria-labelledby="classroom-practice-heading"
        data-state="lesson-practice"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-1">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            Step 3 · Practice Drill
          </p>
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
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Step 4 · Milestone
              </p>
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
