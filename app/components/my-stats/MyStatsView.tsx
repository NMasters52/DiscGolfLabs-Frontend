import { AppPageFrame } from "~/components/app/AppPageFrame";
import { AccuracyByDistanceCard } from "./AccuracyByDistanceCard";
import { AccuracyOverTimeCard } from "./AccuracyOverTimeCard";
import { LatestSessionCard } from "./LatestSessionCard";
import { MyStatsEmptyState } from "./MyStatsEmptyState";
import { MyStatsLoadError } from "./MyStatsLoadError";
import { MyStatsLoading } from "./MyStatsLoading";
import { SessionHistorySection } from "./SessionHistorySection";
import { StatsOverviewGrid } from "./StatsOverviewGrid";
import type { MyStatsViewModel } from "./view-model";

interface MyStatsViewProps {
  viewModel: MyStatsViewModel;
  onRetry: () => void;
  isRetrying?: boolean;
}

export function MyStatsView({
  viewModel,
  onRetry,
  isRetrying,
}: MyStatsViewProps) {
  return (
    <AppPageFrame contentClassName="space-y-6">
      {viewModel.state === "loading" && <MyStatsLoading />}

      {viewModel.state === "loadError" && (
        <MyStatsLoadError
          errorMessage={viewModel.errorMessage}
          onRetry={onRetry}
          isRetrying={isRetrying}
        />
      )}

      {viewModel.state === "empty" && (
        <MyStatsEmptyState practiceHref={viewModel.practiceHref} />
      )}

      {viewModel.state === "ready" &&
        viewModel.overview &&
        viewModel.latestSession && (
          <>
            <header className="space-y-1.5" data-slot="my-stats-header">
              <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-primary">
                Performance Dashboard
              </p>
              <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
                My Stats
              </h1>
              <p className="max-w-prose text-sm text-muted-foreground">
                Lifetime putting totals, distance accuracy, trend progression,
                and full session history.
              </p>
            </header>

            <StatsOverviewGrid overview={viewModel.overview} />

            <LatestSessionCard session={viewModel.latestSession} />

            <div className="grid gap-6 lg:grid-cols-2">
              <AccuracyByDistanceCard rows={viewModel.accuracyByDistance} />
              <AccuracyOverTimeCard model={viewModel.accuracyOverTime} />
            </div>

            <SessionHistorySection rows={viewModel.rows} />
          </>
        )}
    </AppPageFrame>
  );
}
