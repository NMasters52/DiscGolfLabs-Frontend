import { useCallback, useEffect, useRef, useState } from "react";

import { useCreateGameSession } from "~/queries/useCreateGameSession";
import {
  summarizeSessionPayload,
  type DistanceStatsEntry,
  type SavedSessionSummary,
} from "./putting-ladder-hud";

export type { DistanceStatsEntry, SavedSessionSummary };
export { summarizeSessionPayload };

export interface BaseGameSessionPayload {
  totalPutts: number;
  maxDistanceFt: number;
  durationSeconds: number;
  madeByDistance: Record<string, DistanceStatsEntry>;
}

export interface GameSessionPayload extends BaseGameSessionPayload {
  courseId?: string;
  dayNumber?: number;
}

export type SaveStatus = "idle" | "saving" | "saved" | "error";

interface UsePuttingSessionSaveOptions {
  gameSlug: string;
  courseId?: string;
  dayNumber?: number;
  isCompleted: boolean;
  getPayload: () => BaseGameSessionPayload | null;
  onSaveSuccess?: (
    summary: SavedSessionSummary,
    payload: GameSessionPayload,
  ) => void;
  onDiscard?: () => void;
}

/**
 * Orchestrates game session persistence once a Putting Ladder round completes:
 * deduplicates submission across re-renders, holds the exact pending payload
 * for identical-payload retries, and exposes retry/discard error recovery.
 */
export function usePuttingSessionSave({
  gameSlug,
  courseId,
  dayNumber,
  isCompleted,
  getPayload,
  onSaveSuccess,
  onDiscard,
}: UsePuttingSessionSaveOptions) {
  const createSession = useCreateGameSession(gameSlug);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [savedSummary, setSavedSummary] = useState<SavedSessionSummary | null>(
    null,
  );
  const [saveError, setSaveError] = useState<string | null>(null);

  const submittedRef = useRef(false);
  const pendingPayloadRef = useRef<GameSessionPayload | null>(null);
  const onSaveSuccessRef = useRef(onSaveSuccess);
  const onDiscardRef = useRef(onDiscard);

  useEffect(() => {
    onSaveSuccessRef.current = onSaveSuccess;
    onDiscardRef.current = onDiscard;
  }, [onSaveSuccess, onDiscard]);

  const submitSession = useCallback(
    (payload: GameSessionPayload | null) => {
      if (!payload) return;

      setSaveStatus("saving");
      setSaveError(null);

      createSession.mutate(payload, {
        onSuccess: () => {
          pendingPayloadRef.current = null;
          const summary = summarizeSessionPayload(payload);
          setSavedSummary(summary);
          setSaveStatus("saved");
          onSaveSuccessRef.current?.(summary, payload);
        },
        onError: (err: unknown) => {
          setSaveStatus("error");
          const message =
            err instanceof Error && err.message
              ? err.message
              : "Failed to save game session";
          setSaveError(message);
        },
      });
    },
    [createSession],
  );

  useEffect(() => {
    if (!isCompleted) {
      submittedRef.current = false;
      return;
    }

    if (submittedRef.current) {
      return;
    }

    const basePayload = getPayload();
    if (!basePayload) return;

    const payload: GameSessionPayload = {
      ...basePayload,
      ...(courseId ? { courseId } : {}),
      ...(courseId && dayNumber !== undefined ? { dayNumber } : {}),
    };

    submittedRef.current = true;
    pendingPayloadRef.current = payload;
    submitSession(payload);
  }, [isCompleted, courseId, dayNumber, getPayload, submitSession]);

  const retrySave = useCallback(() => {
    submitSession(pendingPayloadRef.current);
  }, [submitSession]);

  const discardSave = useCallback(() => {
    pendingPayloadRef.current = null;
    submittedRef.current = false;
    setSaveStatus("idle");
    setSaveError(null);
    onDiscardRef.current?.();
  }, []);

  const clearSavedNotice = useCallback(() => {
    setSaveStatus((prev) => (prev === "saved" ? "idle" : prev));
  }, []);

  return {
    saveStatus,
    savedSummary,
    saveError,
    retrySave,
    discardSave,
    clearSavedNotice,
  };
}
