export const queryKeys = {
  enrollment: {
    check: (courseId) => ["enrollment", "check", courseId],
  },
  course: {
    // "detail" keeps a course with the slug "list" from colliding with the
    // index's cache entry.
    bySlug: (slug) => ["course", "detail", slug],
    list: () => ["course", "list"],
  },
  gameSession: {
    // Prefix key matching every session list for a gameSlug (all-sessions
    // views and course-scoped views alike).
    allBySlug: (gameSlug) => ["game-sessions", gameSlug],
    bySlug: (gameSlug, courseId) =>
      courseId
        ? ["game-sessions", gameSlug, courseId]
        : ["game-sessions", gameSlug, "all"],
  },
  puttingGame: {
    // Called without a day window, stats() returns the shared prefix key:
    // keys are matched by prefix, so invalidating it marks every cached
    // period (7/30/90 days) stale at once.
    stats: (days) => days === undefined
      ? ["putting-game", "stats"]
      : ["putting-game", "stats", days],
  },
};
