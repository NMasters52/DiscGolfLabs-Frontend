import { useState } from "react";
import { DashboardView } from "~/components/dashboard/DashboardView";
import { DEFAULT_STATS_PERIOD_DAYS } from "~/components/dashboard/stats-period";
import { createDashboardViewModel } from "~/components/dashboard/view-model";
import { PUTTING_LADDER_GAME_SLUG } from "~/game/puttingLadder/rules";
import { defaultQueryOptions } from "~/queries/query-options";
import useCourse from "~/queries/useCourse";
import useEnrollment from "~/queries/useEnrollment";
import { useGameSessions } from "~/queries/useGameSession";
import { usePuttingGameStats } from "~/queries/usePuttingGameStats";

const COURSE_SLUG = "putting-course";

export default function Dashboard() {
  const [statsDays, setStatsDays] = useState(DEFAULT_STATS_PERIOD_DAYS);
  const courseQuery = useCourse(COURSE_SLUG, defaultQueryOptions);
  const enrollmentQuery = useEnrollment(
    courseQuery.data?._id,
    defaultQueryOptions,
  );
  const statsQuery = usePuttingGameStats({
    ...defaultQueryOptions,
    days: statsDays,
  });
  // Fetch all sessions for this game (course + standalone) for every
  // signed-in player so standalone rounds feed Last Session and stats.
  const sessionsQuery = useGameSessions(
    PUTTING_LADDER_GAME_SLUG,
    undefined,
    defaultQueryOptions,
  );

  const viewModel = createDashboardViewModel({
    course: courseQuery.data,
    enrollment: enrollmentQuery.data,
    stats: statsQuery.data,
    sessions: sessionsQuery.data,
    courseLoading: courseQuery.isPending,
    enrollmentLoading: enrollmentQuery.isPending,
    sessionsLoading: sessionsQuery.isPending,
    courseError: courseQuery.error,
    enrollmentError: enrollmentQuery.error,
    sessionsError: sessionsQuery.error,
  });

  const dashboardQueries = [
    courseQuery,
    enrollmentQuery,
    statsQuery,
    sessionsQuery,
  ];

  const handleRetry = () => {
    const errored = dashboardQueries.filter((query) => query.isError);
    const targets = errored.length > 0 ? errored : dashboardQueries;
    void Promise.all(targets.map((query) => query.refetch()));
  };

  const isRetrying =
    viewModel.state === "loadError" &&
    dashboardQueries.some((query) => query.isFetching);

  // The shared shell comes from routes/app/_layout.jsx — no wrapper here.
  return (
    <DashboardView
      viewModel={viewModel}
      onRetry={handleRetry}
      isRetrying={isRetrying}
      statsPeriod={{
        days: statsDays,
        onDaysChange: setStatsDays,
        period: statsQuery.data?.period,
        loading: statsQuery.isPending,
        error: statsQuery.isError
          ? {
              retry: () => { void statsQuery.refetch(); },
              retrying: statsQuery.isFetching,
            }
          : undefined,
      }}
    />
  );
}
