import { Target } from "lucide-react";
import { Link } from "react-router";

import { AppPageFrame } from "~/components/app/AppPageFrame";
import { PuttingLadderGame } from "~/components/games/PuttingLadderGame";
import {
  LADDER_DISTANCES,
  findNextFocus,
  getStationStat,
  type PuttingSessionSummary,
} from "~/components/games/putting-progress-summary";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { cn } from "~/lib/utils";

interface PracticeViewProps {
  gameSlug: string;
  sessions?: PuttingSessionSummary[];
  sessionsLoading: boolean;
  sessionsError: Error | null;
}

function getLatestSession(
  sessions: readonly PuttingSessionSummary[] | undefined,
): PuttingSessionSummary | null {
  if (!sessions?.length) return null;

  let newest: PuttingSessionSummary = sessions[0];
  let newestTime = new Date(newest.createdAt).getTime();

  for (let i = 1; i < sessions.length; i++) {
    const candidate = sessions[i];
    const candidateTime = new Date(candidate.createdAt).getTime();
    if (candidateTime >= newestTime) {
      newest = candidate;
      newestTime = candidateTime;
    }
  }

  return newest;
}

function RecentPracticeCard({
  sessions,
  sessionsLoading,
  sessionsError,
}: Omit<PracticeViewProps, "gameSlug">) {
  const latest = getLatestSession(sessions);
  const latestIsStandalone = latest
    ? latest.courseId !== undefined
      ? latest.courseId === null
      : latest.dayNumber == null
    : false;
  const focus = latest ? findNextFocus(latest) : null;
  const focusPct = focus ? Math.round(focus.stat.percentage) : 0;
  const isStrongCleared = Boolean(focus && focus.allCleared && focusPct >= 80);

  return (
    <Card data-slot="practice-latest-session">
      <CardHeader className="space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <CardTitle className="text-base">Latest session</CardTitle>
          {latest && (
            <span className="shrink-0 font-mono text-xs font-medium text-muted-foreground">
              {latestIsStandalone
                ? "Free Practice"
                : latest.dayNumber != null
                  ? `Day ${latest.dayNumber}`
                  : "Course Session"}{" "}
              · {new Date(latest.createdAt).toLocaleDateString()}
            </span>
          )}
        </div>
        <CardDescription>
          Your most recent completed C1 Step-Back round
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {sessionsLoading && (
          <p className="text-sm text-muted-foreground" data-state="loading">
            Loading your recent session…
          </p>
        )}

        {!sessionsLoading && sessionsError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            Error: {sessionsError.message}
          </p>
        )}

        {!sessionsLoading && !sessionsError && !latest && (
          <div className="flex flex-col gap-3" data-state="empty">
            <p className="text-sm text-muted-foreground">
              No sessions recorded yet. Finish your first C1 Step-Back round
              above to establish your baseline.
            </p>
            <Link
              to="/app/my-stats"
              data-state="view-my-stats"
              className="inline-flex w-fit items-center gap-1 font-mono text-xs font-medium uppercase tracking-[0.14em] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View my stats <span aria-hidden="true">→</span>
            </Link>
          </div>
        )}

        {!sessionsLoading && !sessionsError && latest && (
          <div className="flex flex-col gap-4" data-state="latest-session">
            <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                Overall:
              </span>{" "}
              <span className="font-mono font-semibold tabular-nums text-foreground">
                {latest.overall.made}/{latest.overall.attempted}(
                {latest.overall.percentage}%)
              </span>
            </p>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {LADDER_DISTANCES.map((distance) => {
                const stat = getStationStat(latest, distance);
                const pct = stat ? Math.round(stat.percentage) : null;
                const isFocus =
                  focus !== null &&
                  !focus.allCleared &&
                  focus.distance === distance;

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
              to="/app/my-stats"
              data-state="view-my-stats"
              className="inline-flex w-fit items-center gap-1 font-mono text-xs font-medium uppercase tracking-[0.14em] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View my stats <span aria-hidden="true">→</span>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PracticeView({
  gameSlug,
  sessions,
  sessionsLoading,
  sessionsError,
}: PracticeViewProps) {
  return (
    <AppPageFrame contentClassName="space-y-6">
      <Card
        className="border-l-4 border-l-primary"
        data-slot="practice-ladder-card"
      >
        <CardHeader className="space-y-3">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-primary">
            Free Practice
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            C1 Step-Back
          </h1>
          <CardDescription className="max-w-prose text-foreground">
            Step back from 10ft to 35ft by making at least 3 of 5 putts at each
            station. Every completed round saves straight to your stats and
            session history.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PuttingLadderGame gameSlug={gameSlug} />
        </CardContent>
      </Card>

      <RecentPracticeCard
        sessions={sessions}
        sessionsLoading={sessionsLoading}
        sessionsError={sessionsError}
      />
    </AppPageFrame>
  );
}
