import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { Progress } from "~/components/ui/progress";
import type { DistanceAccuracyRow } from "./view-model";

interface AccuracyByDistanceCardProps {
  rows: readonly DistanceAccuracyRow[];
}

export function AccuracyByDistanceCard({ rows }: AccuracyByDistanceCardProps) {
  return (
    <Card data-slot="my-stats-accuracy-by-distance">
      <CardHeader className="space-y-1">
        <CardTitle className="text-base sm:text-lg">
          Accuracy by Distance
        </CardTitle>
        <CardDescription>
          Lifetime weighted make rate across every practiced distance
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No per-distance putting stats recorded yet.
          </p>
        ) : (
          <ul className="space-y-3.5" aria-label="Lifetime accuracy by distance">
            {rows.map((row) => (
              <li key={row.distanceFt} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {row.feetLabel}
                  </span>
                  <span className="flex items-baseline gap-2 font-mono text-xs tabular-nums">
                    <span className="text-muted-foreground">
                      {row.made}/{row.attempted}
                    </span>
                    <span className="min-w-[3.25rem] text-right font-semibold text-foreground">
                      {row.percentage}%
                    </span>
                  </span>
                </div>
                <Progress
                  value={row.percentage}
                  className="h-2.5"
                  aria-label={`${row.feetLabel} lifetime accuracy: ${row.percentage}% (${row.made} of ${row.attempted})`}
                />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
