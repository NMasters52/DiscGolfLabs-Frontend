import { useQueryClient, useMutation } from "@tanstack/react-query";
import {
  createGameSession,
  GAME_SESSION_SAVE_TIMEOUT_MS,
} from "../api/games";
import { useAuth } from "@clerk/react-router";
import { queryKeys } from "./keys";

export function getTokenWithTimeout(
  getToken,
  timeoutMs = GAME_SESSION_SAVE_TIMEOUT_MS,
) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new Error(
          "Saving your round timed out. Check your connection and try again.",
        ),
      );
    }, timeoutMs);
  });

  return Promise.race([
    Promise.resolve().then(() => getToken()),
    timeoutPromise,
  ]).finally(() => {
    clearTimeout(timeoutId);
  });
}

export function buildCreateGameSessionMutationOptions({
  gameSlug,
  getToken,
  queryClient,
  saveSession = createGameSession,
}) {
  return {
    // Run immediately even when navigator.onLine is false so offline saves fail
    // fast into the retry/discard recovery UI instead of pausing indefinitely.
    networkMode: /** @type {"always"} */ ("always"),
    mutationFn: async (/** @type {{ courseId?: string }} */ payload) => {
      const token = await getTokenWithTimeout(getToken);
      return saveSession(gameSlug, payload, token);
    },
    onSuccess: () => {
      // Prefix-invalidate all session queries for this gameSlug so both
      // course-scoped lesson views and mixed Dashboard/Sessions/Practice
      // views stay in sync after either a course or standalone round.
      queryClient.invalidateQueries({
        queryKey: queryKeys.gameSession.allBySlug(gameSlug),
      });
      // Dashboard make-rate is derived from these stats — refetch so it
      // updates immediately after a session is saved (no manual refresh).
      queryClient.invalidateQueries({
        queryKey: queryKeys.puttingGame.stats(),
      });
    },
  };
}

export function useCreateGameSession(gameSlug) {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation(
    buildCreateGameSessionMutationOptions({
      gameSlug,
      getToken,
      queryClient,
    }),
  );
}
