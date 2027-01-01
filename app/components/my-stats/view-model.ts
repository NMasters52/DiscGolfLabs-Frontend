/**
 * Pure view model for the My Stats dashboard (/app/my-stats).
 *
 * Computes lifetime totals, weighted accuracy, local-calendar streaks,
 * latest session details, lifetime accuracy by distance, per-distance
 * session trend series, and newest-first session history directly from
 * `GET /api/games/c1-step-back-v1/sessions` records.
 */

export interface SessionDistanceStat {
  made: number;
  attempted: number;
  percentage: number;
}

export interface SessionRecord {
  id?: string | number;
  courseId?: string | null;
  dayNumber?: number | null;
  maxDistanceFt?: number;
  durationSeconds?: number;
  createdAt: string;
  overall: SessionDistanceStat;
  distanceStats?: Record<string, SessionDistanceStat>;
}

export type MyStatsViewState = "loading" | "loadError" | "empty" | "ready";

export interface SessionDistanceRow {
  distanceFt: number;
  feetLabel: string;
  made: number;
  attempted: number;
  percentage: number;
}

export interface SessionRow {
  id: string | number;
  /** "Day 3" for course rounds, "Course Session" without dayNumber, or "Free Practice". */
  heading: string;
  isStandalone: boolean;
  dateLabel: string;
  made: number;
  attempted: number;
  missed: number;
  percentage: number;
  /**
   * "30/30(100%)" — rendered directly after the "Overall: " label inside one
   * element so spec regexes like /Overall:.*N\/N/ keep matching.
   */
  overallLabel: string;
  maxDistanceLabel: string;
  durationLabel: string;
  distanceRows: SessionDistanceRow[];
}

export interface StreakSummary {
  current: number;
  best: number;
  practicedToday: boolean;
  lastPracticeDateLabel: string | null;
}

export interface OverviewMetrics {
  totalPutts: {
    attempted: number;
    made: number;
    missed: number;
  };
  /** Weighted lifetime make percentage rounded to 1 decimal place. */
  overallAccuracy: number;
  totalSessions: number;
  streak: StreakSummary;
}

export interface DistanceAccuracyRow {
  distanceFt: number;
  feetLabel: string;
  made: number;
  attempted: number;
  percentage: number;
}

export interface TrendPoint {
  sessionId: string | number;
  createdAt: string;
  dateLabel: string;
  shortDateLabel: string;
  made: number;
  attempted: number;
  percentage: number;
}

export interface AccuracyOverTimeModel {
  availableDistances: number[];
  defaultDistance: number | null;
  seriesByDistance: Record<number, TrendPoint[]>;
}

export interface MyStatsViewModel {
  state: MyStatsViewState;
  overview: OverviewMetrics | null;
  latestSession: SessionRow | null;
  accuracyByDistance: DistanceAccuracyRow[];
  accuracyOverTime: AccuracyOverTimeModel;
  rows: SessionRow[];
  practiceHref: string;
  errorMessage: string | null;
}

export interface MyStatsViewModelInput {
  sessions?: SessionRecord[];
  sessionsLoading: boolean;
  sessionsError: Error | null;
  practiceHref?: string;
  now?: Date;
  timeZone?: string;
}

const MS_PER_DAY = 86_400_000;

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampPercentage(value: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function computeWeightedPercentage(made: number, attempted: number): number {
  if (attempted <= 0) return 0;
  return clampPercentage(roundOneDecimal((made / attempted) * 100));
}

export function formatDuration(seconds?: number): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "—";
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}m ${whole % 60}s`;
}

function createDateFormatters(timeZone?: string) {
  const full = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const short = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
  });
  const dayParts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return {
    formatFull(date: Date): string {
      if (Number.isNaN(date.getTime())) return "—";
      return full.format(date);
    },
    formatShort(date: Date): string {
      if (Number.isNaN(date.getTime())) return "—";
      return short.format(date);
    },
    toCalendarDayKey(date: Date): string | null {
      if (Number.isNaN(date.getTime())) return null;
      let year = "";
      let month = "";
      let day = "";
      for (const part of dayParts.formatToParts(date)) {
        if (part.type === "year") year = part.value;
        else if (part.type === "month") month = part.value;
        else if (part.type === "day") day = part.value;
      }
      if (!year || !month || !day) return null;
      return `${year}-${month}-${day}`;
    },
  };
}

/**
 * Converts a YYYY-MM-DD calendar day key to an integer day index using UTC
 * noon so DST 23h/25h transitions never shift a consecutive calendar day.
 */
function dayKeyToIndex(dayKey: string): number {
  const [yearStr, monthStr, dayStr] = dayKey.split("-");
  const utcNoon = Date.UTC(
    Number(yearStr),
    Number(monthStr) - 1,
    Number(dayStr),
    12,
    0,
    0,
  );
  return Math.round(utcNoon / MS_PER_DAY);
}

function computeStreak(
  sessionsOldestFirst: readonly SessionRecord[],
  now: Date,
  formatters: ReturnType<typeof createDateFormatters>,
): StreakSummary {
  const uniqueDayKeys = new Set<string>();
  let latestDate: Date | null = null;

  for (const session of sessionsOldestFirst) {
    const date = new Date(session.createdAt);
    if (Number.isNaN(date.getTime())) continue;
    latestDate = date;
    const key = formatters.toCalendarDayKey(date);
    if (key) uniqueDayKeys.add(key);
  }

  const lastPracticeDateLabel = latestDate
    ? formatters.formatFull(latestDate)
    : null;

  if (uniqueDayKeys.size === 0) {
    return {
      current: 0,
      best: 0,
      practicedToday: false,
      lastPracticeDateLabel,
    };
  }

  const sortedDayKeys = Array.from(uniqueDayKeys).sort();
  const dayIndices: number[] = [];
  for (const key of sortedDayKeys) {
    dayIndices.push(dayKeyToIndex(key));
  }

  let best = 1;
  let running = 1;
  for (let i = 1; i < dayIndices.length; i++) {
    if (dayIndices[i] - dayIndices[i - 1] === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > best) {
      best = running;
    }
  }

  const todayKey = formatters.toCalendarDayKey(now);
  const practicedToday = todayKey !== null && uniqueDayKeys.has(todayKey);

  let current = 0;
  if (todayKey !== null) {
    const todayIndex = dayKeyToIndex(todayKey);
    let anchorIdx = -1;
    for (let i = dayIndices.length - 1; i >= 0; i--) {
      if (dayIndices[i] <= todayIndex + 1) {
        anchorIdx = i;
        break;
      }
    }
    if (anchorIdx !== -1 && todayIndex - dayIndices[anchorIdx] <= 1) {
      current = 1;
      for (let i = anchorIdx; i > 0; i--) {
        if (dayIndices[i] - dayIndices[i - 1] === 1) {
          current += 1;
        } else {
          break;
        }
      }
    }
  }

  return {
    current,
    best,
    practicedToday,
    lastPracticeDateLabel,
  };
}

function resolveSessionId(
  session: SessionRecord,
  fallbackIndex: number,
): string | number {
  if (session.id != null && session.id !== "") return session.id;
  if (session.createdAt) return `${session.createdAt}-${fallbackIndex}`;
  return `session-${fallbackIndex}`;
}

function toSessionRow(
  session: SessionRecord,
  formatters: ReturnType<typeof createDateFormatters>,
  fallbackIndex: number,
): SessionRow {
  const distanceRows: SessionDistanceRow[] = [];
  if (session.distanceStats) {
    const entries = Object.entries(session.distanceStats);
    entries.sort(([a], [b]) => Number(a) - Number(b));
    for (const [distance, stats] of entries) {
      const distanceFt = Number(distance);
      if (!Number.isFinite(distanceFt)) continue;
      distanceRows.push({
        distanceFt,
        feetLabel: `${distanceFt}ft`,
        made: stats.made,
        attempted: stats.attempted,
        percentage: clampPercentage(stats.percentage),
      });
    }
  }

  const isStandalone =
    session.courseId !== undefined
      ? session.courseId === null
      : session.dayNumber == null;

  const made = session.overall.made;
  const attempted = session.overall.attempted;
  const missed = Math.max(0, attempted - made);
  const percentage = clampPercentage(session.overall.percentage);
  const date = new Date(session.createdAt);

  return {
    id: resolveSessionId(session, fallbackIndex),
    heading: isStandalone
      ? "Free Practice"
      : session.dayNumber != null
        ? `Day ${session.dayNumber}`
        : "Course Session",
    isStandalone,
    dateLabel: formatters.formatFull(date),
    made,
    attempted,
    missed,
    percentage,
    overallLabel: `${made}/${attempted}(${percentage}%)`,
    maxDistanceLabel:
      typeof session.maxDistanceFt === "number" &&
      !Number.isNaN(session.maxDistanceFt)
        ? `${session.maxDistanceFt}ft`
        : "—",
    durationLabel: formatDuration(session.durationSeconds),
    distanceRows,
  };
}

const EMPTY_ACCURACY_OVER_TIME: AccuracyOverTimeModel = {
  availableDistances: [],
  defaultDistance: null,
  seriesByDistance: {},
};

function emptyViewModel(
  state: Exclude<MyStatsViewState, "ready">,
  practiceHref: string,
  errorMessage: string | null = null,
): MyStatsViewModel {
  return {
    state,
    overview: null,
    latestSession: null,
    accuracyByDistance: [],
    accuracyOverTime: EMPTY_ACCURACY_OVER_TIME,
    rows: [],
    practiceHref,
    errorMessage,
  };
}

export function createMyStatsViewModel({
  sessions,
  sessionsLoading,
  sessionsError,
  practiceHref = "/app/practice",
  now = new Date(),
  timeZone,
}: MyStatsViewModelInput): MyStatsViewModel {
  if (sessionsLoading) {
    return emptyViewModel("loading", practiceHref);
  }

  if (sessionsError) {
    return emptyViewModel(
      "loadError",
      practiceHref,
      sessionsError.message || "Failed to fetch game sessions",
    );
  }

  if (!sessions?.length) {
    return emptyViewModel("empty", practiceHref);
  }

  const formatters = createDateFormatters(timeZone);

  const sortedOldestFirst = [...sessions].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  let totalMade = 0;
  let totalAttempted = 0;
  const distanceTotals = new Map<number, { made: number; attempted: number }>();
  const seriesByDistance: Record<number, TrendPoint[]> = {};

  for (let i = 0; i < sortedOldestFirst.length; i++) {
    const session = sortedOldestFirst[i];
    totalMade += session.overall.made;
    totalAttempted += session.overall.attempted;

    const date = new Date(session.createdAt);
    const dateLabel = formatters.formatFull(date);
    const shortDateLabel = formatters.formatShort(date);
    const sessionId = resolveSessionId(session, i);

    if (!session.distanceStats) continue;

    for (const [distanceKey, stats] of Object.entries(session.distanceStats)) {
      const distanceFt = Number(distanceKey);
      if (!Number.isFinite(distanceFt) || stats.attempted <= 0) continue;

      const existing = distanceTotals.get(distanceFt);
      if (existing) {
        existing.made += stats.made;
        existing.attempted += stats.attempted;
      } else {
        distanceTotals.set(distanceFt, {
          made: stats.made,
          attempted: stats.attempted,
        });
      }

      if (!seriesByDistance[distanceFt]) {
        seriesByDistance[distanceFt] = [];
      }
      seriesByDistance[distanceFt].push({
        sessionId,
        createdAt: session.createdAt,
        dateLabel,
        shortDateLabel,
        made: stats.made,
        attempted: stats.attempted,
        percentage: clampPercentage(stats.percentage),
      });
    }
  }

  const availableDistances = Array.from(distanceTotals.keys()).sort(
    (a, b) => a - b,
  );

  const accuracyByDistance: DistanceAccuracyRow[] = [];
  for (const distanceFt of availableDistances) {
    const totals = distanceTotals.get(distanceFt);
    if (!totals) continue;
    accuracyByDistance.push({
      distanceFt,
      feetLabel: `${distanceFt}ft`,
      made: totals.made,
      attempted: totals.attempted,
      percentage: computeWeightedPercentage(totals.made, totals.attempted),
    });
  }

  let defaultDistance: number | null = availableDistances[0] ?? null;
  for (const distanceFt of availableDistances) {
    if ((seriesByDistance[distanceFt]?.length ?? 0) >= 2) {
      defaultDistance = distanceFt;
      break;
    }
  }

  const rows: SessionRow[] = [];
  for (let i = sortedOldestFirst.length - 1; i >= 0; i--) {
    rows.push(toSessionRow(sortedOldestFirst[i], formatters, i));
  }

  const overview: OverviewMetrics = {
    totalPutts: {
      attempted: totalAttempted,
      made: totalMade,
      missed: Math.max(0, totalAttempted - totalMade),
    },
    overallAccuracy: computeWeightedPercentage(totalMade, totalAttempted),
    totalSessions: rows.length,
    streak: computeStreak(sortedOldestFirst, now, formatters),
  };

  return {
    state: "ready",
    overview,
    latestSession: rows[0] ?? null,
    accuracyByDistance,
    accuracyOverTime: {
      availableDistances,
      defaultDistance,
      seriesByDistance,
    },
    rows,
    practiceHref,
    errorMessage: null,
  };
}
