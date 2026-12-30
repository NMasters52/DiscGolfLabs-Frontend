import { DEFAULT_STATS_PERIOD_DAYS } from "../components/dashboard/stats-period";

// Empirically tuned against Chromium DevTools Slow 3G (2000ms RTT, 400kbps):
// POST /api/games/putting-ladder-v1/session takes ~2.4s (~4.5s including a Clerk
// token refresh), so 15s leaves generous headroom for degraded mobile links
// while recovering cleanly from stalled/black-hole connections.
export const GAME_SESSION_SAVE_TIMEOUT_MS = 15_000;

function createTimeoutError(cause) {
  return new Error(
    "Saving your round timed out. Check your connection and try again.",
    { cause },
  );
}

export async function createGameSession(
  gameSlug,
  payload,
  token,
  { timeoutMs = GAME_SESSION_SAVE_TIMEOUT_MS } = {},
) {
  const url = import.meta.env?.VITE_API_URL ?? "";
  const signal =
    typeof AbortSignal !== "undefined" &&
    typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;

  let res;
  try {
    res = await fetch(`${url}/api/games/${gameSlug}/session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (error?.name === "TimeoutError") {
      throw createTimeoutError(error);
    }
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error(
        "You appear to be offline. Reconnect and try again.",
        { cause: error },
      );
    }
    throw new Error(
      "Network error while saving your round. Check your connection and try again.",
      { cause: error },
    );
  }

  if (!res.ok) {
    let errorBody = null;
    try {
      errorBody = await res.json();
    } catch (error) {
      if (error?.name === "TimeoutError") {
        throw createTimeoutError(error);
      }
    }
    throw new Error(errorBody?.error || "Failed to save game session");
  }

  try {
    return await res.json();
  } catch (error) {
    if (error?.name === "TimeoutError") {
      throw createTimeoutError(error);
    }
    throw error;
  }
}

export async function fetchGameSession(gameSlug, courseId, token) {
  const url = import.meta.env.VITE_API_URL;
  const params = new URLSearchParams();

  if (courseId) params.append("courseId", courseId);
  const query = params.toString();
  const res = await fetch(
    `${url}/api/games/${gameSlug}/sessions${query ? `?${query}` : ""}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
  );

  if (!res.ok) {
    throw new Error("Failed to fetch game sessions");
  }

  return res.json();
}

export async function fetchPuttingGameStats(token, days = DEFAULT_STATS_PERIOD_DAYS) {
  const url = import.meta.env.VITE_API_URL;

  const res = await fetch(`${url}/api/stats?${new URLSearchParams({ days: String(days) })}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw new Error("Failed to fetch putting game stats");
  }

  return res.json();
}
