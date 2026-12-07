import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { usePuttingLadderGame } from "../../game/puttingLadder/usePuttingLadderGame";
import { useCreateGameSession } from "../../queries/useCreateGameSession";
import { Button } from "../ui/button";

function summarizePayload(payload) {
  let made = 0;
  let attempted = 0;

  for (const stats of Object.values(payload.madeByDistance ?? {})) {
    made += stats.made ?? 0;
    attempted += stats.attempted ?? 0;
  }

  const percentage =
    attempted > 0 ? Number(((made / attempted) * 100).toFixed(1)) : 0;

  return { made, attempted, percentage };
}

export function PuttingLadderGame({
  gameSlug = "putting-course",
  courseId,
  dayNumber,
}) {
  const {
    currentDistance,
    puttsRemaining,
    make,
    miss,
    isCompleted,
    getPayload,
    reset,
  } = usePuttingLadderGame({ puttsPerRound: 5 });

  const createSession = useCreateGameSession(gameSlug);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [savedSummary, setSavedSummary] = useState(null);
  const [saveError, setSaveError] = useState(null);
  const submittedRef = useRef(false);
  const pendingPayloadRef = useRef(null);

  const submitSession = useCallback(
    (payload) => {
      setSaveStatus("saving");

      createSession.mutate(payload, {
        onSuccess: () => {
          pendingPayloadRef.current = null;
          setSavedSummary(summarizePayload(payload));
          setSaveStatus("saved");
          reset();
        },
        onError: (err) => {
          setSaveStatus("error");
          setSaveError(err?.message || "Failed to save game session");
        },
      });
    },
    [createSession, reset],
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

    const payload = {
      ...basePayload,
      courseId,
      dayNumber,
    };

    submittedRef.current = true;
    pendingPayloadRef.current = payload;
    submitSession(payload);
  }, [isCompleted, courseId, dayNumber, getPayload, submitSession]);

  const recordPutt = (action) => {
    if (saveStatus === "saved") {
      setSaveStatus("idle");
    }
    action();
  };

  const handleDiscardAndRestart = () => {
    pendingPayloadRef.current = null;
    submittedRef.current = false;
    setSaveStatus("idle");
    reset();
  };

  const controlsDisabled =
    saveStatus === "saving" || saveStatus === "error";

  return (
    <div className="flex w-full flex-col items-center gap-5">
      {saveStatus === "saving" && (
        <div
          role="status"
          aria-live="polite"
          data-state="saving"
          className="inline-flex items-center gap-2 rounded-full border border-border bg-muted/60 px-3.5 py-1.5 text-xs font-medium text-foreground"
        >
          <Loader2 className="size-3.5 animate-spin text-primary" aria-hidden="true" />
          <span>Saving your round…</span>
        </div>
      )}

      {saveStatus === "saved" && savedSummary && (
        <div
          role="status"
          aria-live="polite"
          data-state="save-success"
          className="flex w-full max-w-md flex-col items-center gap-1.5 text-center"
        >
          <div className="save-success-pill inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold shadow-sm">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Round saved · {savedSummary.made}/{savedSummary.attempted} (
              {savedSummary.percentage}%)
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Progress report updated. Ready to run it back?
          </p>
        </div>
      )}

      {saveStatus === "error" && (
        <div
          role="alert"
          data-state="save-error"
          className="flex w-full max-w-md flex-col gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-left"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 size-4 shrink-0 text-destructive"
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-semibold text-foreground">
                Could not save this round
              </p>
              <p className="text-xs text-muted-foreground">{saveError}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="h-9"
              onClick={() => submitSession(pendingPayloadRef.current)}
            >
              Retry save
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9"
              onClick={handleDiscardAndRestart}
            >
              Start new round
            </Button>
          </div>
        </div>
      )}

      {/* Readouts: label + value tiles, so the "Current Distance:" pin from
          the mobile-nav spec stays findable as its own text. */}
      <dl className="grid w-full max-w-sm grid-cols-2 gap-3">
        <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-center">
          <dt className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground">
            Current Distance:
          </dt>
          <dd
            className="mt-1 text-xl font-semibold tabular-nums text-foreground"
            data-testid="current-distance-value"
          >
            {currentDistance}ft
          </dd>
        </div>
        <div className="rounded-lg border bg-muted/40 px-3 py-2.5 text-center">
          <dt className="font-mono text-xs uppercase tracking-[0.1em] text-muted-foreground">
            Putts Remaining:
          </dt>
          <dd
            className="mt-1 text-xl font-semibold tabular-nums text-foreground"
            data-testid="putts-remaining-value"
          >
            {puttsRemaining}
          </dd>
        </div>
      </dl>

      {/* Button copy carries the emoji: existing specs pin "❌ Miss" exact
          names and /Make/ //Miss/ role lookups. */}
      <div className="flex w-full max-w-sm gap-3">
        <Button
          className="min-h-11 flex-1"
          onClick={() => recordPutt(make)}
          disabled={controlsDisabled}
        >
          ✅ Make
        </Button>
        <Button
          variant="destructive"
          className="min-h-11 flex-1"
          onClick={() => recordPutt(miss)}
          disabled={controlsDisabled}
        >
          ❌ Miss
        </Button>
      </div>
    </div>
  );
}
