import * as React from "react";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "~/components/ui/toggle-group";
import type { AccuracyOverTimeModel, TrendPoint } from "./view-model";

interface AccuracyOverTimeCardProps {
  model: AccuracyOverTimeModel;
}

const VIEWBOX_WIDTH = 560;
const VIEWBOX_HEIGHT = 210;
const PAD_LEFT = 46;
const PAD_RIGHT = 16;
const PAD_TOP = 16;
const PAD_BOTTOM = 32;
const PLOT_WIDTH = VIEWBOX_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = VIEWBOX_HEIGHT - PAD_TOP - PAD_BOTTOM;
const GRID_LEVELS = [0, 25, 50, 75, 100] as const;
const LABELED_LEVELS = new Set<number>([0, 50, 100]);

function getTickIndices(count: number): number[] {
  if (count <= 0) return [];
  if (count <= 4) {
    const indices: number[] = [];
    for (let i = 0; i < count; i++) {
      indices.push(i);
    }
    return indices;
  }
  const raw = [
    0,
    Math.round((count - 1) / 3),
    Math.round(((count - 1) * 2) / 3),
    count - 1,
  ];
  const unique: number[] = [];
  for (const idx of raw) {
    if (!unique.includes(idx)) unique.push(idx);
  }
  return unique;
}

function xForIndex(index: number, count: number): number {
  if (count <= 1) return PAD_LEFT + PLOT_WIDTH / 2;
  return PAD_LEFT + (index / (count - 1)) * PLOT_WIDTH;
}

function yForPercentage(percentage: number): number {
  return PAD_TOP + ((100 - percentage) / 100) * PLOT_HEIGHT;
}

function buildLinePath(series: readonly TrendPoint[]): string {
  const segments: string[] = [];
  for (let i = 0; i < series.length; i++) {
    const x = xForIndex(i, series.length);
    const y = yForPercentage(series[i].percentage);
    segments.push(`${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return segments.join(" ");
}

function buildAreaPath(linePath: string, count: number): string {
  const lastX = xForIndex(count - 1, count);
  const firstX = xForIndex(0, count);
  const baselineY = PAD_TOP + PLOT_HEIGHT;
  return `${linePath} L ${lastX.toFixed(1)} ${baselineY} L ${firstX.toFixed(1)} ${baselineY} Z`;
}

export function AccuracyOverTimeCard({ model }: AccuracyOverTimeCardProps) {
  const [selectedDistance, setSelectedDistance] = React.useState<number | null>(
    model.defaultDistance,
  );
  const [selectedIndex, setSelectedIndex] = React.useState<number | null>(null);
  const [focusedIndex, setFocusedIndex] = React.useState<number | null>(null);
  const pointRefs = React.useRef<Array<SVGCircleElement | null>>([]);
  const gradientId = React.useId();

  const activeDistance =
    selectedDistance !== null &&
    model.availableDistances.includes(selectedDistance)
      ? selectedDistance
      : model.defaultDistance;

  const series =
    activeDistance !== null
      ? (model.seriesByDistance[activeDistance] ?? [])
      : [];

  const activeIndex =
    series.length > 0
      ? selectedIndex !== null && selectedIndex < series.length
        ? selectedIndex
        : series.length - 1
      : -1;

  const activePoint = activeIndex >= 0 ? series[activeIndex] : null;

  const handleDistanceChange = (value: string) => {
    if (!value) return;
    const nextDistance = Number(value);
    if (!Number.isFinite(nextDistance)) return;
    setSelectedDistance(nextDistance);
    setSelectedIndex(null);
    setFocusedIndex(null);
  };

  const handlePointKeyDown = (
    event: React.KeyboardEvent<SVGCircleElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === "ArrowLeft") {
      nextIndex = Math.max(0, index - 1);
    } else if (event.key === "ArrowRight") {
      nextIndex = Math.min(series.length - 1, index + 1);
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = series.length - 1;
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedIndex(index);
      return;
    }

    if (nextIndex !== null && nextIndex !== index) {
      event.preventDefault();
      setSelectedIndex(nextIndex);
      pointRefs.current[nextIndex]?.focus();
    }
  };

  const tickIndices = getTickIndices(series.length);
  const linePath = series.length >= 2 ? buildLinePath(series) : "";
  const areaPath =
    series.length >= 2 ? buildAreaPath(linePath, series.length) : "";

  return (
    <Card data-slot="my-stats-accuracy-over-time">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <CardTitle className="text-base sm:text-lg">
            Accuracy Over Time
          </CardTitle>
          <CardDescription>
            Session-by-session accuracy at a single distance
          </CardDescription>
        </div>

        {model.availableDistances.length > 0 && activeDistance !== null && (
          <ToggleGroup
            type="single"
            value={String(activeDistance)}
            onValueChange={handleDistanceChange}
            spacing={1}
            aria-label="Filter accuracy trend by distance"
            className="flex w-full flex-wrap gap-1.5"
          >
            {model.availableDistances.map((distance) => (
              <ToggleGroupItem
                key={distance}
                value={String(distance)}
                variant="outline"
                aria-label={`${distance}ft`}
                className="min-h-9 min-w-12 rounded-md border px-2.5 font-mono text-xs font-medium tabular-nums data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                {distance}ft
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </CardHeader>

      <CardContent className="space-y-4">
        {activeDistance === null || series.length < 2 ? (
          <div
            data-state="insufficient-data"
            className="rounded-lg border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground"
          >
            <p className="font-medium text-foreground">
              Not enough sessions at{" "}
              {activeDistance !== null ? `${activeDistance}ft` : "this distance"}{" "}
              yet
            </p>
            <p className="mt-1">
              Play at least 2 sessions at{" "}
              {activeDistance !== null ? `${activeDistance}ft` : "a distance"}{" "}
              to see your accuracy trend over time.
            </p>
            {series.length === 1 && (
              <p className="mt-2 font-mono text-xs tabular-nums text-foreground">
                1 session recorded: {series[0].dateLabel} · {series[0].made}/
                {series[0].attempted} ({series[0].percentage}%)
              </p>
            )}
          </div>
        ) : (
          <>
            {activePoint && (
              <div
                data-slot="trend-readout"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-mono font-medium uppercase tracking-[0.14em] text-primary">
                    {activeIndex === series.length - 1
                      ? "Latest"
                      : `Session ${activeIndex + 1} of ${series.length}`}
                  </span>
                  <span className="text-muted-foreground" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium text-foreground">
                    {activePoint.dateLabel}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 font-mono tabular-nums">
                  <span className="text-muted-foreground">
                    {activePoint.made}/{activePoint.attempted}
                  </span>
                  <span className="text-sm font-semibold text-foreground">
                    {activePoint.percentage}%
                  </span>
                </div>
              </div>
            )}

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
                role="group"
                aria-roledescription="line chart"
                aria-label={`Accuracy over time at ${activeDistance}ft across ${series.length} sessions`}
                className="h-auto w-full select-none"
              >
                <defs>
                  <linearGradient
                    id={gradientId}
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor="var(--primary)"
                      stopOpacity="0.22"
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--primary)"
                      stopOpacity="0.02"
                    />
                  </linearGradient>
                </defs>

                {GRID_LEVELS.map((level) => {
                  const y = yForPercentage(level);
                  const showLabel = LABELED_LEVELS.has(level);
                  return (
                    <g key={level}>
                      <line
                        x1={PAD_LEFT}
                        x2={VIEWBOX_WIDTH - PAD_RIGHT}
                        y1={y}
                        y2={y}
                        stroke="var(--border)"
                        strokeDasharray={level === 0 ? undefined : "3 4"}
                        strokeWidth={1}
                      />
                      {showLabel && (
                        <text
                          x={PAD_LEFT - 8}
                          y={y + 4}
                          textAnchor="end"
                          className="fill-muted-foreground font-mono text-[11px]"
                        >
                          {level}%
                        </text>
                      )}
                    </g>
                  );
                })}

                <path d={areaPath} fill={`url(#${gradientId})`} />

                <path
                  d={linePath}
                  fill="none"
                  stroke="var(--primary)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {activePoint && activeIndex >= 0 && (
                  <line
                    x1={xForIndex(activeIndex, series.length)}
                    x2={xForIndex(activeIndex, series.length)}
                    y1={yForPercentage(activePoint.percentage)}
                    y2={PAD_TOP + PLOT_HEIGHT}
                    stroke="var(--primary)"
                    strokeOpacity={0.35}
                    strokeDasharray="3 3"
                    strokeWidth={1.5}
                  />
                )}

                {tickIndices.map((idx) => {
                  const x = xForIndex(idx, series.length);
                  const anchor =
                    idx === 0
                      ? "start"
                      : idx === series.length - 1
                        ? "end"
                        : "middle";
                  return (
                    <text
                      key={`${idx}-${series[idx].sessionId}`}
                      x={x}
                      y={VIEWBOX_HEIGHT - 8}
                      textAnchor={anchor}
                      className="fill-muted-foreground font-mono text-[11px]"
                    >
                      {series[idx].shortDateLabel}
                    </text>
                  );
                })}

                {series.map((point, index) => {
                  const cx = xForIndex(index, series.length);
                  const cy = yForPercentage(point.percentage);
                  const isSelected = index === activeIndex;
                  const isFocused = index === focusedIndex;

                  return (
                    <g key={`${point.sessionId}-${index}`}>
                      {isFocused && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={10}
                          fill="none"
                          stroke="var(--ring)"
                          strokeWidth={2.5}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSelected ? 5.5 : 3.75}
                        fill={isSelected ? "var(--primary)" : "var(--card)"}
                        stroke="var(--primary)"
                        strokeWidth={2.25}
                        className="pointer-events-none"
                      />
                      <circle
                        ref={(el) => {
                          pointRefs.current[index] = el;
                        }}
                        cx={cx}
                        cy={cy}
                        r={16}
                        fill="transparent"
                        tabIndex={0}
                        role="button"
                        aria-pressed={isSelected}
                        aria-label={`${point.dateLabel} at ${activeDistance}ft: ${point.made} of ${point.attempted}, ${point.percentage}%`}
                        className="cursor-pointer outline-none"
                        onMouseEnter={() => setSelectedIndex(index)}
                        onClick={() => setSelectedIndex(index)}
                        onFocus={() => {
                          setSelectedIndex(index);
                          setFocusedIndex(index);
                        }}
                        onBlur={() => setFocusedIndex(null)}
                        onKeyDown={(event) => handlePointKeyDown(event, index)}
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
