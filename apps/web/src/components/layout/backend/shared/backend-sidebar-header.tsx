import * as React from "react"

import { SidebarHeader } from "@/components/ui/sidebar"
import { SidebarGroupLabel } from "@/components/ui/sidebar";
import { Link } from "@/i18n/navigation";
import { productHomePath } from "@/composition/product-shell";
import { useSidebar } from "@/components/ui/sidebar";
import { Logo, LogoWithText } from "@/components/icons/logo";
import { cn } from "@/lib/utils";

export function BackendSidebarHeader() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";

  return (
    <SidebarHeader className="h-14 justify-center p-0">
      <SidebarGroupLabel
            className={cn(
              "text-primary flex h-14 flex-col justify-center py-0",
              // Center logo when collapsed, left-align when expanded
              collapsed ? "items-center px-0" : "items-start px-6",
              // Prevent hiding and shifting in collapsed state
              "mt-0! opacity-100! group-data-[collapsible=icon]:mt-0! group-data-[collapsible=icon]:opacity-100!"
            )}
          >
          <Link href={productHomePath}>
            {collapsed ? <Logo /> : <LogoWithText />}
          </Link>
      </SidebarGroupLabel>
    </SidebarHeader>
  )
}
