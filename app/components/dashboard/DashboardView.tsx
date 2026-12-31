import { Link } from "react-router";
import { AppPageFrame } from "~/components/app/AppPageFrame";
import { PuttingLadderGame } from "~/components/games/PuttingLadderGame";
import { PUTTING_LADDER_GAME_SLUG } from "~/game/puttingLadder/rules";
import { MakeRateCard, type StatsPeriodSelection } from "./MakeRateCard";
import {
  CalendarDays,
  CircleDot,
  Ruler,
  Target,
  Timer,
  type LucideIcon,
} from "lucide-react";
import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Progress } from "~/components/ui/progress";
import { Skeleton } from "~/components/ui/skeleton";
import type { DashboardViewModel } from "./view-model";

interface DashboardViewProps {
  viewModel: DashboardViewModel;
  onRetry: () => void;
  isRetrying?: boolean;
  /** Selection state for the make-rate card's stats period, owned by the route. */
  statsPeriod: StatsPeriodSelection;
}

function DashboardLoading() {
  return (
    <DashboardFrame>
      <div className="space-y-6" data-state="loading" aria-busy="true">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="space-y-3">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-end justify-between gap-4">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-7 w-12" />
            </div>
            <Skeleton className="h-2.5 w-full" />
          </CardContent>
        </Card>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="h-full">
            <CardHeader>
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-4 w-full max-w-56" />
            </CardHeader>
            <CardContent className="flex flex-1 items-center justify-center">
              <Skeleton className="size-32 rounded-full" />
            </CardContent>
          </Card>

          <Card className="h-full">
            <CardHeader>
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-4 w-48 max-w-full" />
            </CardHeader>
            <CardContent>
              <div className="divide-y divide-border/60">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <Skeleton className="size-9 rounded-md" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3 w-16 max-w-full" />
                      <Skeleton className="h-4 w-20 max-w-full" />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardFrame>
  );
}

function DashboardLoadError({
  onRetry,
  isRetrying,
}: Pick<DashboardViewProps, "onRetry" | "isRetrying">) {
  return (
    <DashboardFrame>
      <Card role="alert" data-state="loadError">
        <CardHeader>
          <CardTitle>We couldn't load your dashboard</CardTitle>
          <CardDescription>
            Try again and we'll fetch your course progress again.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p id="dashboard-retry-context" className="mb-4 text-sm text-muted-foreground">
            Your progress and recent session data are temporarily unavailable.
          </p>
          <Button
            className="min-h-11"
            onClick={onRetry}
            disabled={isRetrying}
            aria-describedby="dashboard-retry-context"
          >
            {isRetrying ? "Retrying…" : "Retry dashboard"}
          </Button>
        </CardContent>
      </Card>
    </DashboardFrame>
  );
}

function DashboardFrame({ children }: { children: React.ReactNode }) {
  return (
    <AppPageFrame>
      <h1 className="sr-only">Dashboard</h1>
      {children}
    </AppPageFrame>
  );
}

function formatDuration(durationSeconds: number | null) {
  if (durationSeconds == null) return "—";

  const minutes = Math.floor(durationSeconds / 60);
  const seconds = durationSeconds % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function formatDate(createdAt: string | null) {
  if (!createdAt) return "—";

  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function CourseSummary({ viewModel }: { viewModel: DashboardViewModel }) {
  const { course, progress } = viewModel;

  return (
    <Card className="border-l-4 border-l-primary" data-state={viewModel.state}>
      <CardHeader className="space-y-3">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-primary">
          Course progress
        </p>
        <CardTitle className="text-2xl sm:text-3xl">
          {viewModel.headline}
        </CardTitle>
        <CardDescription className="font-medium text-foreground">
          {course?.title ?? "Putting course"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          <div className="flex items-end justify-between gap-4">
            <p className="font-mono text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {progress.completedDays} of {progress.totalDays}
              </span>{" "}
              days completed
            </p>
            <p className="font-mono text-xl font-semibold tabular-nums text-foreground">
              {progress.percent}%
            </p>
          </div>
          <Progress
            className="h-2.5"
            value={progress.percent}
            aria-label="Course progress"
          />
        </div>
      </CardContent>
    </Card>
  );
}

interface SessionMetricRowProps {
  icon: LucideIcon;
  label: string;
  value: string;
}

function SessionMetricRow({
  icon: Icon,
  label,
  value,
}: SessionMetricRowProps) {
  return (
    <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="grid size-9 place-items-center rounded-md bg-primary/10 text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0">
        <dt className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {label}
        </dt>
        <dd className="mt-1 wrap-break-word font-mono text-base font-semibold tabular-nums text-foreground">
          {value}
        </dd>
      </div>
    </div>
  );
}

function QuickPracticeCard() {
  return (
    <Card data-slot="dashboard-quick-practice">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-primary">
            Free Practice
          </p>
          <Link
            to="/app/practice"
            className="inline-flex items-center gap-1 font-mono text-xs font-medium uppercase tracking-[0.14em] text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Open Practice <span aria-hidden="true">→</span>
          </Link>
        </div>
        <CardTitle className="text-xl">C1 Step-Back</CardTitle>
        <CardDescription>
          Play a standalone round anytime! The round saves straight to your
          stats and session history.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <PuttingLadderGame gameSlug={PUTTING_LADDER_GAME_SLUG} />
      </CardContent>
    </Card>
  );
}

function LastSessionCard({ viewModel }: { viewModel: DashboardViewModel }) {
  const session = viewModel.latestSession;

  return (
    <Card className="h-full">
      <CardHeader>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <CardTitle className="text-base">Last session</CardTitle>
          {session && (
            <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-medium text-muted-foreground">
              {session.isStandalone
                ? "Free Practice"
                : session.dayNumber != null
                  ? `Day ${session.dayNumber}`
                  : "Course Session"}
            </span>
          )}
        </div>
        <CardDescription>Your most recent putting session</CardDescription>
      </CardHeader>
      <CardContent className="flex-1">
        {!session ? (
          <div className="flex h-full flex-col justify-center gap-1 text-sm text-muted-foreground">
            <p>No sessions yet</p>
            <p>Your first session summary will appear here after you play.</p>
          </div>
        ) : (
          <dl className="divide-y divide-border/60">
            <SessionMetricRow
              icon={Target}
              label="Make rate"
              value={
                session.makeRate == null
                  ? "—"
                  : `${Math.round(session.makeRate)}%`
              }
            />
            <SessionMetricRow
              icon={CircleDot}
              label="Putts made"
              value={
                session.made == null || session.attempted == null
                  ? "—"
                  : `${session.made}/${session.attempted}`
              }
            />
            <SessionMetricRow
              icon={Ruler}
              label="Max distance"
              value={
                session.maxDistanceFt == null
                  ? "—"
                  : `${session.maxDistanceFt}ft`
              }
            />
            <SessionMetricRow
              icon={CalendarDays}
              label="Played"
              value={formatDate(session.createdAt)}
            />
            <SessionMetricRow
              icon={Timer}
              label="Duration"
              value={formatDuration(session.durationSeconds)}
            />
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

export function DashboardView({
  viewModel,
  onRetry,
  isRetrying,
  statsPeriod,
}: DashboardViewProps) {
  if (viewModel.state === "loading") return <DashboardLoading />;
  if (viewModel.state === "loadError") {
    return <DashboardLoadError onRetry={onRetry} isRetrying={isRetrying} />;
  }

  const firstSessionHref =
    viewModel.state === "firstSession" && viewModel.course
      ? `/app/courses/${viewModel.course.slug}/learn/day/${viewModel.currentDay ?? 1}`
      : viewModel.state === "notEnrolled" &&
          viewModel.makeRateStatus === "firstSession"
        ? "/app/practice"
        : undefined;

  return (
    <DashboardFrame>
      <div className="space-y-6">
        <CourseSummary viewModel={viewModel} />
        <QuickPracticeCard />
        <div className="grid gap-6 md:grid-cols-2">
          <MakeRateCard
            firstSessionHref={firstSessionHref}
            stats={{ makeRate: viewModel.makeRate, status: viewModel.makeRateStatus, sessionCount: viewModel.recentSessionCount }}
            period={statsPeriod}
          />
          <LastSessionCard viewModel={viewModel} />
        </div>
      </div>
    </DashboardFrame>
  );
}
