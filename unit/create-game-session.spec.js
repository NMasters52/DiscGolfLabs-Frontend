import { test, expect } from "@playwright/test";
import { QueryClient, onlineManager } from "@tanstack/react-query";
import { createGameSession } from "../app/api/games.js";
import {
  buildCreateGameSessionMutationOptions,
  getTokenWithTimeout,
} from "../app/queries/useCreateGameSession.js";
import { queryKeys } from "../app/queries/keys.js";

const SAMPLE_PAYLOAD = {
  totalPutts: 30,
  maxDistanceFt: 35,
  durationSeconds: 95,
  courseId: "course-1",
  dayNumber: 1,
  madeByDistance: {
    10: { made: 5, attempted: 5 },
    15: { made: 5, attempted: 5 },
    20: { made: 5, attempted: 5 },
    25: { made: 5, attempted: 5 },
    30: { made: 5, attempted: 5 },
    35: { made: 5, attempted: 5 },
  },
};

function stubNavigatorOnline(value) {
  const hadOwn = Object.prototype.hasOwnProperty.call(globalThis, "navigator");
  const originalDescriptor = Object.getOwnPropertyDescriptor(
    globalThis,
    "navigator",
  );
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { onLine: value },
  });
  return () => {
    if (hadOwn && originalDescriptor) {
      Object.defineProperty(globalThis, "navigator", originalDescriptor);
    } else {
      delete globalThis.navigator;
    }
  };
}

test("createGameSession aborts a stalled fetch and reports a timeout error", async () => {
  const originalFetch = globalThis.fetch;
  let capturedSignal;
  globalThis.fetch = (_url, init) => {
    capturedSignal = init?.signal;
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(init.signal.reason);
      });
    });
  };

  try {
    await expect(
      createGameSession("putting-ladder-v1", SAMPLE_PAYLOAD, "tok-1", {
        timeoutMs: 40,
      }),
    ).rejects.toThrow(/timed out/i);
    expect(capturedSignal).toBeDefined();
    expect(capturedSignal.aborted).toBe(true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("createGameSession classifies a timeout while reading a stalled response body", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => ({
    ok: true,
    json: () =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal.reason);
        });
      }),
  });

  try {
    let caught;
    try {
      await createGameSession("putting-ladder-v1", SAMPLE_PAYLOAD, "tok-1", {
        timeoutMs: 40,
      });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught.message).toBe(
      "Saving your round timed out. Check your connection and try again.",
    );
    expect(caught.cause?.name).toBe("TimeoutError");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("createGameSession reports an offline error when fetch rejects while offline", async () => {
  const originalFetch = globalThis.fetch;
  const restoreNavigator = stubNavigatorOnline(false);
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  try {
    await expect(
      createGameSession("putting-ladder-v1", SAMPLE_PAYLOAD, "tok-1", {
        timeoutMs: 1_000,
      }),
    ).rejects.toThrow(/offline/i);
  } finally {
    globalThis.fetch = originalFetch;
    restoreNavigator();
  }
});

test("createGameSession reports a network error when fetch rejects while online", async () => {
  const originalFetch = globalThis.fetch;
  const restoreNavigator = stubNavigatorOnline(true);
  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };

  try {
    await expect(
      createGameSession("putting-ladder-v1", SAMPLE_PAYLOAD, "tok-1", {
        timeoutMs: 1_000,
      }),
    ).rejects.toThrow(/network error/i);
  } finally {
    globalThis.fetch = originalFetch;
    restoreNavigator();
  }
});

test("createGameSession preserves API error messages on non-OK HTTP responses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ error: "Database unavailable" }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });

  try {
    await expect(
      createGameSession("putting-ladder-v1", SAMPLE_PAYLOAD, "tok-1", {
        timeoutMs: 1_000,
      }),
    ).rejects.toThrow("Database unavailable");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("getTokenWithTimeout resolves fast tokens and times out stalled refreshes", async () => {
  await expect(
    getTokenWithTimeout(async () => "fresh-token", 100),
  ).resolves.toBe("fresh-token");

  await expect(
    getTokenWithTimeout(() => new Promise(() => {}), 40),
  ).rejects.toThrow(/timed out/i);
});

test("useCreateGameSession options run while offline instead of pausing", async () => {
  const queryClient = new QueryClient();
  let saveCalls = 0;

  onlineManager.setOnline(false);
  try {
    const options = buildCreateGameSessionMutationOptions({
      gameSlug: "putting-ladder-v1",
      getToken: async () => null,
      queryClient,
      saveSession: async () => {
        saveCalls += 1;
        throw new Error("You appear to be offline. Reconnect and try again.");
      },
    });

    expect(options.networkMode).toBe("always");

    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, options);

    await expect(mutation.execute(SAMPLE_PAYLOAD)).rejects.toThrow(/offline/i);
    expect(saveCalls).toBe(1);
    expect(mutation.state.isPaused).toBe(false);
    expect(mutation.state.status).toBe("error");
  } finally {
    onlineManager.setOnline(true);
    queryClient.clear();
  }
});

test("useCreateGameSession invalidates session and stats queries on success", async () => {
  const queryClient = new QueryClient();
  const invalidated = [];
  const originalInvalidate = queryClient.invalidateQueries.bind(queryClient);
  queryClient.invalidateQueries = async (filters) => {
    invalidated.push(filters?.queryKey);
    return originalInvalidate(filters);
  };

  try {
    const options = buildCreateGameSessionMutationOptions({
      gameSlug: "putting-ladder-v1",
      getToken: async () => "valid-token",
      queryClient,
      saveSession: async (_slug, payload, token) => {
        expect(token).toBe("valid-token");
        expect(payload).toEqual(SAMPLE_PAYLOAD);
        return { id: "saved-1" };
      },
    });

    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, options);

    await expect(mutation.execute(SAMPLE_PAYLOAD)).resolves.toEqual({
      id: "saved-1",
    });
    expect(invalidated).toEqual([
      queryKeys.gameSession.allBySlug("putting-ladder-v1"),
      queryKeys.puttingGame.stats(),
    ]);
  } finally {
    queryClient.clear();
  }
});

test("useCreateGameSession supports standalone payloads without courseId or dayNumber", async () => {
  const queryClient = new QueryClient();
  const invalidated = [];
  const originalInvalidate = queryClient.invalidateQueries.bind(queryClient);
  queryClient.invalidateQueries = async (filters) => {
    invalidated.push(filters?.queryKey);
    return originalInvalidate(filters);
  };

  const standalonePayload = {
    totalPutts: 30,
    maxDistanceFt: 35,
    durationSeconds: 95,
    madeByDistance: SAMPLE_PAYLOAD.madeByDistance,
  };

  try {
    const options = buildCreateGameSessionMutationOptions({
      gameSlug: "putting-ladder-v1",
      getToken: async () => "valid-token",
      queryClient,
      saveSession: async (_slug, payload, token) => {
        expect(token).toBe("valid-token");
        expect(payload).toEqual(standalonePayload);
        expect("courseId" in payload).toBe(false);
        expect("dayNumber" in payload).toBe(false);
        return { id: "standalone-1" };
      },
    });

    const mutation = queryClient
      .getMutationCache()
      .build(queryClient, options);

    await expect(mutation.execute(standalonePayload)).resolves.toEqual({
      id: "standalone-1",
    });
    expect(invalidated).toEqual([
      queryKeys.gameSession.allBySlug("putting-ladder-v1"),
      queryKeys.puttingGame.stats(),
    ]);
  } finally {
    queryClient.clear();
  }
});
