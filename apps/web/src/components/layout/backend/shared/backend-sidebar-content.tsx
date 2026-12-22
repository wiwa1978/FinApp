"use client"

import * as React from "react"

import {
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
} from "@/components/ui/sidebar"
import MobileSidebarClose from "@/components/layout/backend/shared/mobile-sidebar-close";
import BackendSidebarMenuItems from "@/components/layout/backend/shared/backend-sidebar-menuitems";
import { FinappSidebarPortfolioSwitcher } from "@/features/finapp/components/FinappSidebarPortfolioSwitcher";

export function BackendSidebarContent() {
  return (
    <SidebarContent className="px-3 group-data-[collapsible=icon]:px-1">
      <MobileSidebarClose />
      <FinappSidebarPortfolioSwitcher />
      <SidebarGroup>
        <SidebarGroupContent>
          <SidebarMenu className="space-y-1">
            <BackendSidebarMenuItems />
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>
  )
}
