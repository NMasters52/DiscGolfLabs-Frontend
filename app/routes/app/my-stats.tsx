import { MyStatsView } from "~/components/my-stats/MyStatsView";
import { createMyStatsViewModel } from "~/components/my-stats/view-model";
import { PUTTING_LADDER_GAME_SLUG } from "~/game/puttingLadder/rules";
import { defaultQueryOptions } from "~/queries/query-options";
import { useGameSessions } from "~/queries/useGameSession";

export default function MyStats() {
  const sessionsQuery = useGameSessions(
    PUTTING_LADDER_GAME_SLUG,
    undefined,
    defaultQueryOptions,
  );

  const viewModel = createMyStatsViewModel({
    sessions: sessionsQuery.data,
    sessionsLoading: sessionsQuery.isPending,
    sessionsError: sessionsQuery.error,
  });

  const handleRetry = () => {
    void sessionsQuery.refetch();
  };

  const isRetrying =
    viewModel.state === "loadError" && sessionsQuery.isFetching;

  // The shared shell comes from routes/app/_layout.jsx — no wrapper here.
  return (
    <MyStatsView
      viewModel={viewModel}
      onRetry={handleRetry}
      isRetrying={isRetrying}
    />
  );
}
