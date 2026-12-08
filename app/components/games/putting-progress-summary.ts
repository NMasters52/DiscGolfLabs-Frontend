/**
 * Pure summary helpers for the Progress Report's Last Session panel and
 * practice-aware course day indicators.
 */

export const LADDER_DISTANCES = [10, 15, 20, 25, 30, 35] as const;

export interface DistanceStat {
  made: number;
  attempted: number;
  percentage: number;
}

export interface PuttingSessionSummary {
  id: string;
  dayNumber?: number | null;
  course?: string | null;
  courseId?: string | null;
  maxDistanceFt?: number;
  durationSeconds?: number;
  createdAt: string;
  overall: DistanceStat;
  distanceStats?: Record<string, DistanceStat>;
}

export interface NextFocusResult {
  distance: number;
  stat: DistanceStat;
  allCleared: boolean;
}

function getCourseSessions<
  T extends Pick<PuttingSessionSummary, "dayNumber" | "course" | "courseId">,
>(
  sessions: readonly T[] | null | undefined,
  courseId?: string | null,
): T[] {
  if (!sessions?.length) {
    return [];
  }

  return sessions.filter((session) => {
    const sessionCourseId = session.courseId ?? session.course;
    if (courseId && sessionCourseId != null && String(sessionCourseId) !== String(courseId)) {
      return false;
    }
    return (
      typeof session.dayNumber === "number" &&
      Number.isInteger(session.dayNumber) &&
      session.dayNumber >= 1
    );
  });
}

/**
 * Return the most recent practice session matching the given course and lesson
 * `dayNumber`, or null if none exists.
 */
export function getLatestSessionForDay<
  T extends Pick<
    PuttingSessionSummary,
    "createdAt" | "dayNumber" | "course" | "courseId"
  >,
>(
  sessions: readonly T[] | null | undefined,
  dayNumber: number,
  courseId?: string | null,
): T | null {
  let newest: T | null = null;
  let newestTime = -Infinity;

  for (const session of getCourseSessions(sessions, courseId)) {
    if (session.dayNumber !== dayNumber) continue;
    const candidateTime = new Date(session.createdAt).getTime();
    if (candidateTime > newestTime) {
      newest = session;
      newestTime = candidateTime;
    }
  }

  return newest;
}

/**
 * Collect distinct lesson day numbers that have at least one recorded practice
 * session for the given course.
 */
export function getPracticedDays(
  sessions:
    | readonly Pick<PuttingSessionSummary, "dayNumber" | "course" | "courseId">[]
    | null
    | undefined,
  courseId?: string | null,
): Set<number> {
  return new Set(
    getCourseSessions(sessions, courseId).map((session) => session.dayNumber!),
  );
}

/** Read a single ladder station's stats, or null if not attempted in this session. */
export function getStationStat(
  session: Pick<PuttingSessionSummary, "distanceStats">,
  distance: number,
): DistanceStat | null {
  const raw = session.distanceStats?.[String(distance)];
  return raw && raw.attempted > 0 ? raw : null;
}

/**
 * Find the next station to drill: the closest attempted distance below the 60%
 * ladder threshold, or the weakest attempted distance (tie-breaking furthest)
 * when every reached station cleared 60%.
 */
export function findNextFocus(
  session: Pick<PuttingSessionSummary, "distanceStats">,
): NextFocusResult | null {
  let weakest: { distance: number; stat: DistanceStat } | null = null;

  for (const distance of LADDER_DISTANCES) {
    const stat = getStationStat(session, distance);
    if (!stat) continue;

    if (stat.percentage < 60) {
      return { distance, stat, allCleared: false };
    }

    if (!weakest || stat.percentage <= weakest.stat.percentage) {
      weakest = { distance, stat };
    }
  }

  return weakest ? { ...weakest, allCleared: true } : null;
}
