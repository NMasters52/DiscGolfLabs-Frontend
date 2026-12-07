import { Target } from "lucide-react";
import { Link } from "react-router";
import { cn } from "../../lib/utils";
import { useGameSessions } from "../../queries/useGameSession";
import {
  LADDER_DISTANCES,
  findNextFocus,
  getLatestSessionForDay,
  getStationStat,
} from "./putting-progress-summary";

/**
 * Destination for the lesson page's full session-history link.
 */
export const SESSIONS_HREF = "/app/sessions";

/**
 * Compact progress summary for the lesson day page: the latest recorded
 * session (per-station distance strip + coaching focus bar) and a link to
 * full history on the Sessions page. Pinned text contract kept here:
 * "Overall: made/attempted(pct)%" renders in one element so spec regexes
 * like /Overall:.*N\/N/ keep matching.
 */
export function PuttingProgressView({ gameSlug, courseId, dayNumber }) {
  const {
    data: sessions,
    isLoading,
    error,
  } = useGameSessions(gameSlug, courseId);

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground" data-state="loading">
        Loading your progress…
      </p>
    );
  }

  if (error) {
    return (
      <p role="alert" className="text-sm font-medium text-destructive">
        Error: {error.message}
      </p>
    );
  }

  const latest = getLatestSessionForDay(sessions, dayNumber, courseId);

  if (!latest) {
    return (
      <div className="flex flex-col gap-3" data-state="empty">
        <p className="text-sm text-muted-foreground">
          No practice session recorded for Day {dayNumber} yet. Play a round of
          the putting ladder above to log your baseline.
        </p>
        <Link
          to={SESSIONS_HREF}
          data-state="view-all-sessions"
          className="inline-flex w-fit items-center gap-1 font-mono text-xs font-medium uppercase tracking-[0.14em] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          View all sessions <span aria-hidden="true">→</span>
        </Link>
      </div>
    );
  }

  const focus = findNextFocus(latest);
  const focusPct = focus ? Math.round(focus.stat.percentage) : 0;
  const isStrongCleared = Boolean(focus && focus.allCleared && focusPct >= 80);

  return (
    <div className="flex flex-col gap-4" data-state="latest-session">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="flex flex-wrap items-baseline gap-x-1.5 text-sm font-semibold text-foreground">
          <span>Last Session</span>
          <span aria-hidden="true" className="text-muted-foreground">
            -
          </span>
          <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">
            {new Date(latest.createdAt).toLocaleDateString()}
          </span>
        </h3>
        <span className="shrink-0 font-mono text-xs font-medium tabular-nums text-muted-foreground">
          Day {latest.dayNumber}
        </span>
      </div>

      <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
          Overall:
        </span>{" "}
        <span className="font-mono font-semibold tabular-nums text-foreground">
          {latest.overall.made}/
          {latest.overall.attempted}({latest.overall.percentage}%)
        </span>
      </p>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {LADDER_DISTANCES.map((distance) => {
          const stat = getStationStat(latest, distance);
          const pct = stat ? Math.round(stat.percentage) : null;
          const isFocus =
            focus !== null && !focus.allCleared && focus.distance === distance;

          return (
            <div
              key={distance}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-lg border px-2 py-2 text-center",
                stat === null
                  ? "border-border bg-muted/40 text-muted-foreground"
                  : pct !== null && pct >= 80
                    ? "border-accent/40 bg-accent/10 text-foreground"
                    : pct !== null && pct >= 60
                      ? "border-primary/30 bg-primary/10 text-foreground"
                      : "border-destructive/40 bg-destructive/10 text-foreground",
                isFocus && "ring-2 ring-destructive/40",
              )}
            >
              <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                {distance}ft
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums">
                {stat ? `${stat.made}/${stat.attempted}` : "—"}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                {pct !== null ? `${pct}%` : "Unplayed"}
              </span>
            </div>
          );
        })}
      </div>

      {focus && (
        <div
          data-slot="next-focus"
          className={cn(
            "flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5",
            isStrongCleared
              ? "border-accent/40 bg-accent/10"
              : "border-primary/30 bg-primary/10",
          )}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Target
              className={cn(
                "size-4 shrink-0",
                isStrongCleared ? "text-accent" : "text-primary",
              )}
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="text-xs font-semibold text-foreground">
                {!focus.allCleared
                  ? `Work on ${focus.distance}ft`
                  : focusPct < 80
                    ? `Sharpen ${focus.distance}ft`
                    : `Keep pushing ${focus.distance}ft`}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {focusPct < 80
                  ? `${focus.stat.made}/${focus.stat.attempted} last round · Push for 80%+`
                  : focusPct === 100
                    ? `${focus.stat.made}/${focus.stat.attempted} last round · Clean sweep across every station`
                    : `${focus.stat.made}/${focus.stat.attempted} last round · Dialed in across the board`}
              </span>
            </div>
          </div>

          <span
            className={cn(
              "shrink-0 rounded-md px-2 py-1 font-mono text-xs font-semibold tabular-nums",
              isStrongCleared
                ? "bg-accent/20 text-foreground dark:text-accent"
                : "bg-primary/15 text-primary",
            )}
          >
            {focusPct}%
          </span>
        </div>
      )}

      <Link
        to={SESSIONS_HREF}
        data-state="view-all-sessions"
        className="inline-flex w-fit items-center gap-1 font-mono text-xs font-medium uppercase tracking-[0.14em] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        View all sessions <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
