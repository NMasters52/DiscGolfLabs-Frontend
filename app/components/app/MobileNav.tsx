import * as React from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import {
  BarChart3,
  BookOpen,
  LayoutDashboard,
  Menu,
  Target,
  type LucideIcon,
} from "lucide-react";

import { resolveMobileTab } from "~/components/app/navigation";
import { MoreSheet } from "~/components/app/MoreSheet";
import { useIsMobile } from "~/hooks/use-mobile";
import { cn } from "~/lib/utils";

/** Search parameter that marks the More sheet as open in the URL. */
const MORE_PARAM = "more";
const MORE_HISTORY_STATE = "mobileMoreReturnTo";

function MobileTab({
  to,
  icon: Icon,
  label,
  active,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium leading-tight whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
        active
          ? "text-primary"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      <Icon className="size-5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}

/**
 * The phone (<768px) navigation surface: a fixed Dashboard, Practice,
 * Courses, My Stats, More bottom bar plus the More sheet. Hidden at desktop
 * widths, where the sidebar is the only navigation chrome.
 *
 * The sheet's open state lives in a `?more` search parameter instead of
 * component state: opening pushes a history entry, so the browser/device
 * Back gesture closes the sheet. Manual dismissal consumes that same entry;
 * a directly loaded sheet URL is closed in place. Destination links replace
 * the sheet entry so Back returns to the page with the sheet closed.
 */
export function MobileNav() {
  const location = useLocation();
  const { pathname } = location;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isMobile = useIsMobile();
  const moreButtonRef = React.useRef<HTMLButtonElement>(null);
  const sheetOpen = searchParams.has(MORE_PARAM);

  const activeTab = resolveMobileTab(pathname);
  const moreActive = activeTab === "more" || sheetOpen;

  const openSheet = () => {
    if (sheetOpen) return;
    const params = new URLSearchParams(searchParams);
    params.set(MORE_PARAM, "1");
    navigate({ pathname, search: `?${params}`, hash: location.hash }, {
      state: {
        ...location.state,
        [MORE_HISTORY_STATE]: `${pathname}${searchParams.size ? `?${searchParams}` : ""}${location.hash}`,
      },
      preventScrollReset: true,
    });
  };

  const closeSheet = React.useCallback(() => {
    const params = new URLSearchParams(searchParams);
    params.delete(MORE_PARAM);
    const search = params.size ? `?${params}` : "";
    const destination = `${pathname}${search}${location.hash}`;
    if (location.state?.[MORE_HISTORY_STATE] === destination) {
      navigate(-1);
      return;
    }
    navigate({ pathname, search, hash: location.hash }, {
      replace: true,
      state: location.state,
      preventScrollReset: true,
    });
  }, [location, pathname, searchParams, navigate]);

  return (
    <>
      <nav
        data-slot="mobile-nav"
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 touch-manipulation border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <MobileTab
          to="/app/dashboard"
          icon={LayoutDashboard}
          label="Dashboard"
          active={activeTab === "dashboard"}
        />
        <MobileTab
          to="/app/practice"
          icon={Target}
          label="Practice"
          active={activeTab === "practice"}
        />
        <MobileTab
          to="/app/courses"
          icon={BookOpen}
          label="Courses"
          active={activeTab === "course"}
        />
        <MobileTab
          to="/app/my-stats"
          icon={BarChart3}
          label="My Stats"
          active={activeTab === "my-stats"}
        />
        <button
          type="button"
          ref={moreButtonRef}
          onClick={openSheet}
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          aria-current={activeTab === "more" ? "page" : undefined}
          data-active={moreActive}
          className={cn(
            "flex min-h-14 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 px-0.5 text-[11px] font-medium leading-tight whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            moreActive
              ? "text-primary"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Menu className="size-5 shrink-0" aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
      {/* isMobile closes both sheets when the viewport crosses md while one
          is open, so a resize does not leave an invisible mobile overlay and
          focus trap on the desktop layout. */}
      <MoreSheet
        open={sheetOpen && isMobile}
        onOpenChange={(next) => (next ? openSheet() : closeSheet())}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          moreButtonRef.current?.focus();
        }}
      />
    </>
  );
}
