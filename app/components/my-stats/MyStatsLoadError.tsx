import { Button } from "~/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card";

interface MyStatsLoadErrorProps {
  errorMessage: string | null;
  onRetry: () => void;
  isRetrying?: boolean;
}

export function MyStatsLoadError({
  errorMessage,
  onRetry,
  isRetrying,
}: MyStatsLoadErrorProps) {
  return (
    <Card role="alert" data-state="loadError">
      <CardHeader>
        <CardTitle>We couldn&apos;t load your stats</CardTitle>
        <CardDescription>
          Try again and we&apos;ll fetch your putting sessions again.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <p
          id="my-stats-retry-context"
          className="mb-4 text-sm text-muted-foreground"
        >
          {errorMessage
            ? `Error: ${errorMessage}`
            : "Your session history and stats are temporarily unavailable."}
        </p>
        <Button
          className="min-h-11"
          onClick={onRetry}
          disabled={isRetrying}
          aria-describedby="my-stats-retry-context"
        >
          {isRetrying ? "Retrying…" : "Retry"}
        </Button>
      </CardContent>
    </Card>
  );
}
