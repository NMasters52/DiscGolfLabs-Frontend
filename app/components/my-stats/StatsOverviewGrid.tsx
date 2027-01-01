import type * as React from "react";
import {
  CalendarCheck2,
  CircleDot,
  Flame,
  Target,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent } from "~/components/ui/card";
import { cn } from "~/lib/utils";
import type { OverviewMetrics } from "./view-model";

interface StatsOverviewGridProps {
  overview: OverviewMetrics;
}

const numberFormatter = new Intl.NumberFormat("en-US");

function OverviewStatCard({
  slot,
  label,
  icon: Icon,
  value,
  subtext,
  subtextClassName,
}: {
  slot: string;
  label: string;
  icon: LucideIcon;
  value: React.ReactNode;
  subtext: string;
  subtextClassName?: string;
}) {
  return (
    <Card data-slot={slot} className="gap-2 py-4">
      <CardContent className="flex min-w-0 flex-col gap-1.5 px-4">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {label}
          </span>
          <Icon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        </div>
        <p className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground sm:text-3xl">
          {value}
        </p>
        <p className={cn("text-xs text-muted-foreground", subtextClassName)}>
          {subtext}
        </p>
      </CardContent>
    </Card>
  );
}

export function StatsOverviewGrid({ overview }: StatsOverviewGridProps) {
  const { totalPutts, overallAccuracy, totalSessions, streak } = overview;

  const streakSubtext = streak.practicedToday
    ? `Best: ${streak.best}d · Practiced today`
    : streak.lastPracticeDateLabel
      ? `Best: ${streak.best}d · Last ${streak.lastPracticeDateLabel}`
      : `Best: ${streak.best}d`;

  return (
    <section
      aria-label="Lifetime overview"
      data-slot="my-stats-overview"
      className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
    >
      <OverviewStatCard
        slot="stat-total-putts"
        label="Total Putts"
        icon={CircleDot}
        value={numberFormatter.format(totalPutts.attempted)}
        subtext={`${numberFormatter.format(totalPutts.made)} made · ${numberFormatter.format(totalPutts.missed)} missed`}
        subtextClassName="font-mono tabular-nums"
      />
      <OverviewStatCard
        slot="stat-overall-accuracy"
        label="Accuracy"
        icon={Target}
        value={`${overallAccuracy}%`}
        subtext="Weighted lifetime rate"
      />
      <OverviewStatCard
        slot="stat-total-sessions"
        label="Sessions"
        icon={CalendarCheck2}
        value={numberFormatter.format(totalSessions)}
        subtext={`Completed ${totalSessions === 1 ? "round" : "rounds"}`}
      />
      <OverviewStatCard
        slot="stat-streak"
        label="Streak"
        icon={Flame}
        value={
          <>
            {streak.current}{" "}
            <span className="text-sm font-medium text-muted-foreground">
              {streak.current === 1 ? "day" : "days"}
            </span>
          </>
        }
        subtext={streakSubtext}
        subtextClassName="leading-snug"
      />
    </section>
  );
}
