"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { CreditCard } from "lucide-react"

import { SidebarFooter, useSidebar } from "@/components/ui/sidebar"
import { UserDropdown } from "@/components/layout/backend/shared/user-dropdown"
import { CreditProgressBar } from "@/components/layout/backend/shared/credit-progress-bar"
import { SubscriptionProgressBar } from "@/components/layout/backend/shared/subscription-progress-bar"
import { hasBillingSurface } from "@/config/backend-navbar-dashboard"
import { getMyApplicationConfig } from "@/lib/api/me"
import { webQueryKeys } from "@/lib/query/keys"

export function BackendSidebarFooter() {
  const { state } = useSidebar()
  const isCollapsed = state === "collapsed"
  const applicationConfigQuery = useQuery({
    queryKey: webQueryKeys.applicationConfig,
    queryFn: getMyApplicationConfig,
    staleTime: 60_000,
  })
  const showNoBilling =
    applicationConfigQuery.isSuccess && !hasBillingSurface(applicationConfigQuery.data)

  return (
    <SidebarFooter className="bg-muted/30 border-t pt-2">
      <CreditProgressBar />
      <SubscriptionProgressBar />
      {showNoBilling && (
        <div className="px-3 pb-1">
          <div
            title="No billing enabled"
            className={`flex items-center rounded-lg p-2 text-xs text-muted-foreground ${
              isCollapsed ? "justify-center" : "gap-2"
            }`}
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0 opacity-70" />
            {!isCollapsed && <span>No billing enabled</span>}
          </div>
        </div>
      )}
      <div className="h-px w-full bg-muted-foreground/30" />
      <div><UserDropdown /></div>
    </SidebarFooter>
  )
}
