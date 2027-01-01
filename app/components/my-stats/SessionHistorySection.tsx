import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "~/components/ui/accordion";
import { Badge } from "~/components/ui/badge";
import { Card } from "~/components/ui/card";
import { Progress } from "~/components/ui/progress";
import type { SessionRow } from "./view-model";

interface SessionHistorySectionProps {
  rows: readonly SessionRow[];
}

export function SessionHistorySection({ rows }: SessionHistorySectionProps) {
  return (
    <section
      aria-labelledby="session-history-heading"
      data-slot="my-stats-session-history"
      className="space-y-3"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2
          id="session-history-heading"
          className="text-lg font-semibold tracking-tight text-foreground"
        >
          Session History
        </h2>
        <span
          data-state="total-sessions"
          className="font-mono text-xs font-medium tabular-nums text-muted-foreground"
        >
          {rows.length} {rows.length === 1 ? "session" : "sessions"}
        </span>
      </div>

      {/* One listitem per session — e2e persistence proofs count these via the
          list's accessible name ("Session history"). */}
      <Accordion type="multiple" asChild>
        <ul
          className="space-y-3"
          aria-label="Session history"
          data-state="session-list"
        >
          {rows.map((row) => (
            <li key={row.id}>
              <Card
                data-state="session-card"
                className="gap-0 overflow-hidden py-0"
              >
                <AccordionItem value={String(row.id)} className="border-b-0">
                  <AccordionTrigger className="items-center px-4 py-3.5 hover:no-underline sm:px-5">
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5 text-left">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="text-sm font-semibold text-foreground">
                          {row.heading}
                        </span>
                        <Badge
                          variant={row.isStandalone ? "secondary" : "outline"}
                          className="font-mono text-[10px]"
                        >
                          {row.dateLabel}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                        <span className="inline-flex items-baseline gap-1.5">
                          <span className="font-mono uppercase tracking-[0.12em] text-muted-foreground">
                            Overall:
                          </span>
                          <span className="font-mono font-semibold tabular-nums text-foreground">
                            {row.overallLabel}
                          </span>
                        </span>
                        <span className="inline-flex items-baseline gap-1.5">
                          <span className="font-mono uppercase tracking-[0.12em] text-muted-foreground">
                            Max
                          </span>
                          <span className="font-mono font-medium tabular-nums text-foreground">
                            {row.maxDistanceLabel}
                          </span>
                        </span>
                        <span className="inline-flex items-baseline gap-1.5">
                          <span className="font-mono uppercase tracking-[0.12em] text-muted-foreground">
                            Duration
                          </span>
                          <span className="font-mono tabular-nums text-foreground">
                            {row.durationLabel}
                          </span>
                        </span>
                      </div>
                    </div>
                  </AccordionTrigger>

                  <AccordionContent className="border-t bg-muted/20 px-4 pb-4 pt-3 sm:px-5">
                    {row.distanceRows.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No per-distance breakdown recorded for this session.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        <p className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                          Performance by Distance
                        </p>
                        <div className="space-y-2">
                          {row.distanceRows.map((distance) => (
                            <div
                              key={distance.feetLabel}
                              className="space-y-1"
                            >
                              <div className="flex items-baseline justify-between gap-2 font-mono text-xs tabular-nums">
                                <span className="font-semibold text-foreground">
                                  {distance.feetLabel}
                                </span>
                                <span className="text-muted-foreground">
                                  {distance.made}/{distance.attempted} (
                                  {distance.percentage}%)
                                </span>
                              </div>
                              <Progress
                                value={distance.percentage}
                                className="h-2"
                                aria-label={`${row.heading} ${distance.feetLabel}: ${distance.made} of ${distance.attempted}, ${distance.percentage}%`}
                              />
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </AccordionContent>
                </AccordionItem>
              </Card>
            </li>
          ))}
        </ul>
      </Accordion>
    </section>
  );
}
