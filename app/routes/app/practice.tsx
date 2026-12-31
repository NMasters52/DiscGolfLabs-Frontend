import { PracticeView } from "~/components/practice/PracticeView";
import { PUTTING_LADDER_GAME_SLUG } from "~/game/puttingLadder/rules";
import { defaultQueryOptions } from "~/queries/query-options";
import { useGameSessions } from "~/queries/useGameSession";

export default function Practice() {
  const sessionsQuery = useGameSessions(
    PUTTING_LADDER_GAME_SLUG,
    undefined,
    defaultQueryOptions,
  );

  // The shared shell comes from routes/app/_layout.jsx — no wrapper here.
  return (
    <PracticeView
      gameSlug={PUTTING_LADDER_GAME_SLUG}
      sessions={sessionsQuery.data}
      sessionsLoading={sessionsQuery.isPending}
      sessionsError={sessionsQuery.error}
    />
  );
}
