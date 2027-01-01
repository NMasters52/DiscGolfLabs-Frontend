import { Badge } from "~/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { cn } from "~/lib/utils";
import type { SessionRow } from "./view-model";

interface LatestSessionCardProps {
  session: SessionRow;
}

export function LatestSessionCard({ session }: LatestSessionCardProps) {
  const metrics = [
    { label: "Accuracy", value: `${session.percentage}%`, accent: true },
    { label: "Attempts", value: String(session.attempted) },
    { label: "Makes", value: String(session.made) },
    { label: "Misses", value: String(session.missed) },
    { label: "Max Distance", value: session.maxDistanceLabel },
    { label: "Duration", value: session.durationLabel },
  ];

  return (
    <Card
      data-slot="my-stats-latest-session"
      className="border-l-4 border-l-primary"
    >
      <CardHeader className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-primary">
            Latest Session
          </p>
          <Badge variant={session.isStandalone ? "secondary" : "default"}>
            {session.heading}
          </Badge>
        </div>
        <CardTitle className="text-lg sm:text-xl">
          {session.dateLabel}
        </CardTitle>
        <CardDescription>
          Your most recent completed C1 Step-Back round
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="rounded-lg border bg-muted/30 px-3 py-2.5"
            >
              <dt className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                {metric.label}
              </dt>
              <dd
                className={cn(
                  "mt-1 font-mono text-lg font-semibold tabular-nums",
                  metric.accent ? "text-primary" : "text-foreground",
                )}
              >
                {metric.value}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
