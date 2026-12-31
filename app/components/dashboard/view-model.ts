export type DashboardState =
  | "loading"
  | "loadError"
  | "notEnrolled"
  | "firstSession"
  | "inProgress"
  | "completed";

export type MakeRateStatus =
  | "firstSession"
  | "populated"
  | "zero"
  | "noRecentSessions"
  | "unavailable";

export interface DashboardCourse {
  id: string;
  slug: string;
  title: string;
  totalDays: number;
}

export interface DashboardProgress {
  completedDays: number;
  totalDays: number;
  percent: number;
}

export interface DashboardSession {
  id: string;
  courseId: string | null;
  dayNumber: number | null;
  isStandalone: boolean;
  made: number | null;
  attempted: number | null;
  makeRate: number | null;
  maxDistanceFt: number | null;
  durationSeconds: number | null;
  createdAt: string | null;
}

export interface DashboardViewModel {
  state: DashboardState;
  course: DashboardCourse | null;
  progress: DashboardProgress;
  currentDay: number | null;
  headline: string;
  description: string;
  makeRate: number | null;
  makeRateStatus: MakeRateStatus;
  recentSessionCount: number | null;
  latestSession: DashboardSession | null;
  error: unknown | null;
}

interface DashboardSnapshot {
  course?: Record<string, unknown> | null;
  enrollment?: Record<string, unknown> | null;
  stats?: Record<string, any> | null;
  sessions?: Array<Record<string, any>> | null;
  courseLoading?: boolean;
  enrollmentLoading?: boolean;
  sessionsLoading?: boolean;
  courseError?: unknown;
  enrollmentError?: unknown;
  sessionsError?: unknown;
}

const toPositiveInteger = (value: unknown, fallback: number) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
};

const toNonNegativeNumber = (value: unknown, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
};

const toOptionalNonNegativeNumber = (value: unknown): number | null => {
  if (value == null) return null;

  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
};

const toOptionalPercentage = (value: unknown): number | null => {
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 100
    ? value
    : null;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

const createProgress = (
  currentDay: number,
  totalDays: number,
): DashboardProgress => {
  const completedDays = clamp(currentDay - 1, 0, totalDays);

  return {
    completedDays,
    totalDays,
    percent: Math.round((completedDays / totalDays) * 100),
  };
};

const normalizeCourse = (
  course: Record<string, unknown>,
  enrollment: Record<string, unknown> | null | undefined,
): DashboardCourse => {
  const totalDays = toPositiveInteger(
    course.totalDays ?? enrollment?.totalDays,
    1,
  );

  return {
    id: String(course._id ?? course.id ?? ""),
    slug: String(course.slug ?? ""),
    title: String(course.title ?? "Putting course"),
    totalDays,
  };
};

const normalizeSession = (
  session: Record<string, any>,
): DashboardSession => {
  const courseId = session.courseId == null ? null : String(session.courseId);
  const dayNumber =
    session.dayNumber == null ? null : toPositiveInteger(session.dayNumber, 1);
  const isStandalone =
    session.courseId !== undefined ? courseId === null : dayNumber === null;

  return {
    id: String(session.id ?? session._id ?? ""),
    courseId,
    dayNumber,
    isStandalone,
    made: toOptionalNonNegativeNumber(session.overall?.made),
    attempted: toOptionalNonNegativeNumber(session.overall?.attempted),
    makeRate: toOptionalPercentage(session.overall?.percentage),
    maxDistanceFt:
      session.maxDistanceFt == null
        ? null
        : toNonNegativeNumber(session.maxDistanceFt),
    durationSeconds:
      session.durationSeconds == null
        ? null
        : toNonNegativeNumber(session.durationSeconds),
    createdAt: session.createdAt == null ? null : String(session.createdAt),
  };
};

const loadingViewModel = (): DashboardViewModel => ({
  state: "loading",
  course: null,
  progress: { completedDays: 0, totalDays: 1, percent: 0 },
  currentDay: null,
  headline: "Loading your dashboard",
  description: "Your course progress is on its way.",
  makeRate: null,
  makeRateStatus: "unavailable",
  recentSessionCount: null,
  latestSession: null,
  error: null,
});

const errorViewModel = (error: unknown): DashboardViewModel => ({
  state: "loadError",
  course: null,
  progress: { completedDays: 0, totalDays: 1, percent: 0 },
  currentDay: null,
  headline: "We couldn't load your dashboard",
  description: "Try again and we'll fetch your course progress again.",
  makeRate: null,
  makeRateStatus: "unavailable",
  recentSessionCount: null,
  latestSession: null,
  error,
});

const pickLatestSession = (
  sessions: readonly Record<string, any>[],
): DashboardSession | null => {
  if (sessions.length === 0) return null;

  let latest = sessions[sessions.length - 1];
  let latestTime = latest.createdAt ? new Date(latest.createdAt).getTime() : NaN;

  for (const session of sessions) {
    const candidateTime = session.createdAt
      ? new Date(session.createdAt).getTime()
      : NaN;
    if (Number.isFinite(candidateTime) && (!Number.isFinite(latestTime) || candidateTime > latestTime)) {
      latest = session;
      latestTime = candidateTime;
    }
  }

  return normalizeSession(latest);
};

const summarizeSessionPerformance = (
  sessions: readonly Record<string, any>[],
  stats: Record<string, any> | null | undefined,
) => {
  const latestSession = pickLatestSession(sessions);
  const hasSessions = sessions.length > 0;
  const recentSessionCount = toOptionalNonNegativeNumber(
    stats?.overall?.sessionCount,
  );
  // A zero session count means the recent period is empty, so any API-reported
  // rate is a derived zero and must not be presented as a genuine 0% result.
  const makeRate =
    recentSessionCount === 0
      ? null
      : hasSessions
        ? toOptionalPercentage(stats?.overall?.makeRate)
        : null;
  const makeRateStatus: MakeRateStatus = !hasSessions
    ? "firstSession"
    : recentSessionCount === 0
      ? "noRecentSessions"
      : makeRate == null
        ? "unavailable"
        : makeRate === 0
          ? "zero"
          : "populated";

  return {
    hasSessions,
    latestSession,
    recentSessionCount,
    makeRate,
    makeRateStatus,
  };
};

export function createDashboardViewModel(
  snapshot: DashboardSnapshot,
): DashboardViewModel {
  const courseIsReady = Boolean(snapshot.course) && !snapshot.courseError;
  const isEnrolled = snapshot.enrollment?.enrolled === true;
  // Keep free users' Dashboard resilient: only enrolled users block the whole
  // page on sessions loading/errors, so "Enroll to start" and Quick Practice
  // stay visible during a sessions outage.
  const requiredDataIsLoading =
    snapshot.courseLoading ||
    (courseIsReady && snapshot.enrollmentLoading) ||
    (isEnrolled && snapshot.sessionsLoading);

  if (requiredDataIsLoading) {
    return loadingViewModel();
  }

  const error =
    snapshot.courseError ||
    snapshot.enrollmentError ||
    (isEnrolled && snapshot.sessionsError);

  if (error) {
    return errorViewModel(error);
  }

  if (!snapshot.course || !snapshot.enrollment) {
    return errorViewModel(new Error("Dashboard data is unavailable"));
  }

  const course = normalizeCourse(snapshot.course, snapshot.enrollment);

  if (!isEnrolled) {
    if (snapshot.sessionsLoading || snapshot.sessionsError) {
      return {
        state: "notEnrolled",
        course,
        progress: { completedDays: 0, totalDays: course.totalDays, percent: 0 },
        currentDay: null,
        headline: "Enroll to start",
        description: "Join the putting course to see your first day here.",
        makeRate: null,
        makeRateStatus: "unavailable",
        recentSessionCount: null,
        latestSession: null,
        error: null,
      };
    }

    const sessions = snapshot.sessions ?? [];
    const {
      latestSession,
      recentSessionCount,
      makeRate,
      makeRateStatus,
    } = summarizeSessionPerformance(sessions, snapshot.stats);

    return {
      state: "notEnrolled",
      course,
      progress: { completedDays: 0, totalDays: course.totalDays, percent: 0 },
      currentDay: null,
      headline: "Enroll to start",
      description: "Join the putting course to see your first day here.",
      makeRate,
      makeRateStatus,
      recentSessionCount,
      latestSession,
      error: null,
    };
  }

  const sessions = snapshot.sessions ?? [];
  const {
    hasSessions,
    latestSession,
    recentSessionCount,
    makeRate,
    makeRateStatus,
  } = summarizeSessionPerformance(sessions, snapshot.stats);

  const currentDay = toPositiveInteger(snapshot.enrollment.currentDay, 1);
  const progress = createProgress(currentDay, course.totalDays);
  const isCompleted = currentDay > course.totalDays;

  return {
    state: isCompleted
      ? "completed"
      : hasSessions
        ? "inProgress"
        : "firstSession",
    course,
    progress: isCompleted
      ? { completedDays: course.totalDays, totalDays: course.totalDays, percent: 100 }
      : progress,
    currentDay,
    headline: isCompleted
      ? "Course Complete"
      : hasSessions
        ? `Continue Day ${currentDay}`
        : "Start Day 1",
    description: isCompleted
      ? "You completed every day of the putting course."
      : hasSessions
        ? `${progress.completedDays} of ${course.totalDays} days completed.`
        : "Your first session will give your progress a place to start.",
    makeRate,
    makeRateStatus,
    recentSessionCount,
    latestSession,
    error: null,
  };
}
