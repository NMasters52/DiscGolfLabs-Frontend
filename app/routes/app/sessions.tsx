import { SessionsView } from "~/components/sessions/SessionsView";
import { createSessionsViewModel } from "~/components/sessions/view-model";
import { PUTTING_LADDER_GAME_SLUG } from "~/game/puttingLadder/rules";
import { defaultQueryOptions } from "~/queries/query-options";
import { useGameSessions } from "~/queries/useGameSession";

export default function Sessions() {
  const sessionsQuery = useGameSessions(
    PUTTING_LADDER_GAME_SLUG,
    undefined,
    defaultQueryOptions,
  );

  const viewModel = createSessionsViewModel({
    sessions: sessionsQuery.data,
    sessionsLoading: sessionsQuery.isPending,
    sessionsError: sessionsQuery.error,
  });

  // The shared shell comes from routes/app/_layout.jsx — no wrapper here.
  return <SessionsView viewModel={viewModel} />;
}
