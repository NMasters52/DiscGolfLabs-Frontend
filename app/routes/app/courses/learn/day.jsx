import {
  useOutletContext,
  Navigate,
  useParams,
} from "react-router";
import useCompleteDay from "../../../../queries/useCompleteDay";
import { useGameSessions } from "../../../../queries/useGameSession";
import { PUTTING_LADDER_GAME_SLUG } from "../../../../game/puttingLadder/rules";
import { PuttingLadderGame } from "../../../../components/games/PuttingLadderGame";
import { PuttingProgressView } from "../../../../components/games/PuttingProgressView";
import { getPracticedDays } from "../../../../components/games/putting-progress-summary";
import { LessonDayView } from "../../../../components/learn/LessonDayView";
import { buildLessonDayViewModel } from "../../../../components/learn/lesson-day-view-model";
import { getLearnDayRedirect } from "./redirect";

export default function LearnDay() {
  const { dayNumber, slug } = useParams();
  const { course, enrollment } = useOutletContext();

  const day = Number(dayNumber);
  const lesson = course?.days?.find((d) => d.dayNumber === day);
  const gameSlug = course
    ? (lesson?.gameSlug ?? PUTTING_LADDER_GAME_SLUG)
    : undefined;
  const {
    data: sessions,
    isPending: isSessionsPending,
    isError: isSessionsError,
  } = useGameSessions(gameSlug, course?._id);

  const sessionsStatus =
    sessions !== undefined
      ? "ready"
      : isSessionsError
        ? "error"
        : isSessionsPending
          ? "loading"
          : "error";

  const {
    mutate: completeDay,
    isPending,
    error,
    isError,
  } = useCompleteDay(course?._id);

  if (!course || !enrollment) {
    return null;
  }

  const redirectDestination = getLearnDayRedirect({
    dayNumber,
    currentDay: enrollment.currentDay,
    totalDays: course.days.length,
  });

  if (redirectDestination) {
    return <Navigate to={redirectDestination} replace />;
  }

  const handleComplete = () => {
    completeDay(day);
  };

  const viewModel = buildLessonDayViewModel({
    courseTitle: course.title,
    dayNumber: lesson.dayNumber,
    totalDays: course.days.length,
    title: lesson.title,
    description: lesson.description,
    currentDay: enrollment.currentDay,
    courseSlug: slug,
    videoUrl: lesson.videoUrl,
    practiceFocus: lesson.practiceFocus ?? lesson.focus ?? null,
    practicedDays: getPracticedDays(sessions, course._id),
    sessionsStatus,
  });

  return (
    <LessonDayView
      viewModel={viewModel}
      onComplete={handleComplete}
      isPending={isPending}
      errorMessage={isError ? error.message : null}
      gameSlot={
        <PuttingLadderGame
          key={`${course._id}:${day}`}
          gameSlug={gameSlug}
          courseId={course._id}
          dayNumber={day}
          practiceFocus={viewModel.practiceFocus}
        />
      }
      progressSlot={
        <PuttingProgressView
          gameSlug={gameSlug}
          courseId={course._id}
          dayNumber={day}
        />
      }
    />
  );
}
