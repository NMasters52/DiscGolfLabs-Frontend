import { ArrowRight } from "lucide-react";
import { Link } from "react-router";

import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "~/components/ui/card";

interface MyStatsEmptyStateProps {
  practiceHref: string;
}

export function MyStatsEmptyState({ practiceHref }: MyStatsEmptyStateProps) {
  return (
    <Card className="border-l-4 border-l-primary" data-state="empty">
      <CardHeader className="space-y-2">
        <p className="font-mono text-xs font-medium uppercase tracking-[0.18em] text-primary">
          Performance Dashboard
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
          My Stats
        </h1>
        <CardDescription className="max-w-prose text-foreground">
          No sessions yet. Complete your first putting round to unlock your
          lifetime totals, distance breakdown, accuracy trends, and session
          history.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild className="min-h-11">
          <Link to={practiceHref}>
            Start a practice session
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
