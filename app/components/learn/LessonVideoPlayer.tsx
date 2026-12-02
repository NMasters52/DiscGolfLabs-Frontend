import { Clock, Pause, Play, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import {
  formatTimestamp,
  type LessonMediaFixture,
  type TranscriptSegment,
} from "./lesson-media-fixtures";

export type PlaybackRate = 1 | 1.25 | 1.5;

interface LessonVideoPlayerProps {
  lessonTitle: string;
  dayNumber: number;
  media: LessonMediaFixture;
  activeSegment: TranscriptSegment | null;
  currentTime: number;
  isPlaying: boolean;
  playbackRate: PlaybackRate;
  isMuted: boolean;
  seekAnnouncement: string | null;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onCycleRate: () => void;
  onToggleMute: () => void;
}

export function LessonVideoPlayer({
  lessonTitle,
  dayNumber,
  media,
  activeSegment,
  currentTime,
  isPlaying,
  playbackRate,
  isMuted,
  seekAnnouncement,
  onTogglePlay,
  onSeek,
  onCycleRate,
  onToggleMute,
}: LessonVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const progressPct =
    media.durationSeconds > 0
      ? Math.min(100, (currentTime / media.durationSeconds) * 100)
      : 0;

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (Math.abs(el.currentTime - currentTime) > 1.2) {
      el.currentTime = currentTime;
    }
    el.playbackRate = playbackRate;
    el.muted = isMuted;
    if (isPlaying && el.paused) {
      el.play().catch(() => {});
    } else if (!isPlaying && !el.paused) {
      el.pause();
    }
  }, [currentTime, isPlaying, playbackRate, isMuted]);

  return (
    <section
      aria-label="Lesson video"
      data-state="lesson-video"
      data-current-time={Math.floor(currentTime)}
      className="w-full"
    >
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/50 px-3.5 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
              Step 1 · Watch
            </span>
            <span className="truncate text-xs font-medium text-foreground sm:text-sm">
              {activeSegment ? activeSegment.heading : lessonTitle}
            </span>
          </div>
          <Badge variant="secondary" className="font-mono tabular-nums">
            <Clock className="size-3" aria-hidden="true" />
            {media.durationLabel}
          </Badge>
        </div>

        <div className="relative aspect-video w-full overflow-hidden bg-[#0b121b] text-[#f0f4f8]">
          {media.videoUrl ? (
            <video
              ref={videoRef}
              src={media.videoUrl}
              className="size-full object-cover"
              playsInline
              onTimeUpdate={(event) =>
                onSeek(Math.floor(event.currentTarget.currentTime))
              }
            />
          ) : (
            <div className="relative flex size-full flex-col justify-between bg-[linear-gradient(135deg,#0f1722_0%,#13263a_60%,#0c1724_100%)] p-4 sm:p-6">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-md border border-[#2d4a6f] bg-[#132235]/90 px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-[#6deaf9]">
                  Day {dayNumber} Instruction
                </span>
                {media.isTemporaryFixture && (
                  <span className="font-mono text-[11px] text-[#9fb2c9]">
                    Test Lesson Stream
                  </span>
                )}
              </div>

              <div className="flex flex-1 items-center justify-center">
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? "Pause video" : "Play video"}
                  className="flex items-center gap-2.5 rounded-full border border-[#6deaf9]/50 bg-[#0e7490] px-5 py-3 text-sm font-semibold text-white shadow-md transition-colors hover:bg-[#0c637b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6deaf9]"
                >
                  {isPlaying ? (
                    <Pause className="size-5" aria-hidden="true" />
                  ) : (
                    <Play className="size-5" aria-hidden="true" />
                  )}
                  <span>{isPlaying ? "Pause Lesson" : "Play Lesson"}</span>
                </button>
              </div>

              <div className="rounded-lg border border-[#243b55] bg-[#0b131e]/85 px-3 py-2 backdrop-blur-xs">
                <p className="line-clamp-2 text-xs leading-relaxed text-[#e2ecf6] sm:text-sm">
                  {activeSegment?.text ?? lessonTitle}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-border bg-card px-3.5 py-2.5 sm:px-4">
          <div className="relative flex items-center">
            <div className="pointer-events-none absolute inset-x-0 h-1.5 rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-150"
                style={{ width: `${progressPct}%` }}
              />
              {media.transcript.map((segment) => {
                const leftPct =
                  media.durationSeconds > 0
                    ? (segment.startSeconds / media.durationSeconds) * 100
                    : 0;
                return (
                  <span
                    key={segment.id}
                    aria-hidden="true"
                    className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background ring-1 ring-border"
                    style={{ left: `${leftPct}%` }}
                  />
                );
              })}
            </div>
            <input
              type="range"
              min={0}
              max={media.durationSeconds}
              value={Math.floor(currentTime)}
              onChange={(event) => onSeek(Number(event.target.value))}
              aria-label="Seek lesson video"
              className="relative z-10 h-4 w-full cursor-pointer appearance-none bg-transparent accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={onTogglePlay}
                aria-label={isPlaying ? "Pause video" : "Play video"}
                className="h-9 px-2.5"
              >
                {isPlaying ? (
                  <Pause data-icon="inline-start" aria-hidden="true" />
                ) : (
                  <Play data-icon="inline-start" aria-hidden="true" />
                )}
                <span className="text-xs">{isPlaying ? "Pause" : "Play"}</span>
              </Button>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {formatTimestamp(currentTime)} / {media.durationLabel}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {seekAnnouncement && (
                <span
                  aria-live="polite"
                  className="hidden font-mono text-[11px] font-medium text-primary sm:inline"
                >
                  {seekAnnouncement}
                </span>
              )}
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onCycleRate}
                aria-label="Playback speed"
                className="h-9 px-2.5 font-mono text-xs tabular-nums"
              >
                {playbackRate}x
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={onToggleMute}
                aria-label={isMuted ? "Unmute" : "Mute"}
                className="size-9"
              >
                {isMuted ? (
                  <VolumeX className="size-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="size-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
