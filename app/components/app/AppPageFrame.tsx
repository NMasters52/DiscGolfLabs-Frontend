import type { ReactNode } from "react";
import { cn } from "~/lib/utils";

interface AppPageFrameProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

/**
 * Shared layout wrapper for authenticated /app pages.
 * Inherits the page canvas background from SidebarInset (bg-background).
 */
export function AppPageFrame({
  children,
  className,
  contentClassName,
}: AppPageFrameProps) {
  return (
    <div className={cn("flex flex-1 flex-col p-4 md:p-6", className)}>
      <div className={cn("mx-auto w-full max-w-5xl", contentClassName)}>
        {children}
      </div>
    </div>
  );
}
