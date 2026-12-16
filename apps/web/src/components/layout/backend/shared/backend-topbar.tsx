import { BackendTopbarNotifications } from "@/components/layout/backend/shared/backend-topbar-notifications";
import { BackendTopbarMarketplace } from "./backend-topbar-marketplace";
import { BackendTopbarCart } from "./backend-topbar-cart";
import { BackendTopbarBreadcrumbs } from "./backend-topbar-breadcrumbs";
import { BackendTopbarAppSwitcher } from "./backend-topbar-appswitcher";

export function BackendTopbar() {
  return (
    <header className="bg-background/95 supports-backdrop-filter:bg-background/60 sticky top-0 z-10 flex h-14 items-center border-b border-border/90 px-2 backdrop-blur sm:px-4 xl:px-6">
      <div className="flex min-w-0 w-full items-center justify-between gap-2 sm:gap-3">
        <BackendTopbarBreadcrumbs />
        <div className="flex min-w-0 flex-1 items-center">
          <BackendTopbarAppSwitcher />
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <BackendTopbarMarketplace />
          <BackendTopbarCart />
          <BackendTopbarNotifications />
        </div>
      </div>
    </header>
  );
}
