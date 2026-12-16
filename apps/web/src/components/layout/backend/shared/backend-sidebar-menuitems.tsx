"use client";

import { usePathname, useSearchParams } from "next/navigation";
import {
  SidebarGroupLabel,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { cn, stripLocaleFromPath } from "@/lib/utils";
import { useDashboardNav } from "@/components/providers/backend-nav-provider";

export default function BackendSidebarMenuItems() {
  const t = useTranslations();
  const path = usePathname();
  const searchParams = useSearchParams();
  const { setOpenMobile, isMobile } = useSidebar();
  const { navItems } = useDashboardNav();

  type DashboardNavItemWithActive = typeof navItems[number] & { active: boolean };

  const normalizedPath = stripLocaleFromPath(path);
  const currentTab = searchParams.get("tab");

  const items: DashboardNavItemWithActive[] = navItems.map((item) => {
    const [baseUrl, query] = item.url.split("?");
    const active = query
      ? normalizedPath === baseUrl &&
        new URLSearchParams(query).get("tab") === currentTab
      : [item.url, ...(item.activePaths ?? [])].some(
          (prefix) =>
            normalizedPath === prefix || normalizedPath.startsWith(`${prefix}/`),
        );
    return { ...item, active };
  });

  const grouped: Array<{ groupKey: string | null; items: DashboardNavItemWithActive[] }> = [];
  const groupIndexByKey = new Map<string, number>();

  for (const item of items) {
    const key = item.groupKey ?? "__ungrouped__";
    const existingIdx = groupIndexByKey.get(key);
    if (existingIdx !== undefined) {
      grouped[existingIdx]!.items.push(item);
    } else {
      groupIndexByKey.set(key, grouped.length);
      grouped.push({ groupKey: item.groupKey ?? null, items: [item] });
    }
  }

  const handleMenuClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  return (
    <>
      {grouped.map((group, groupIdx) => (
        <div key={group.groupKey ?? `group-${groupIdx}`} className={cn(groupIdx > 0 && "pt-3")}>
          {group.groupKey ? (
            <SidebarGroupLabel className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {t(group.groupKey as Parameters<typeof t>[0])}
            </SidebarGroupLabel>
          ) : null}
          <div className="space-y-0.5">
            {group.items.map((item) => (
              <SidebarMenuItem key={item.url}>
                <SidebarMenuButton
                  asChild
                  isActive={item.active}
                  className={cn(
                    "hover:bg-primary/10 hover:text-primary relative h-10 w-full justify-start rounded-xl px-3 group-data-[collapsible=icon]:px-1 py-2 text-sm font-medium transition-all duration-150",
                    item.active && "bg-primary/12 text-primary font-semibold",
                  )}
                >
                  <Link
                    href={item.url}
                    aria-current={item.active ? "page" : undefined}
                    onClick={handleMenuClick}
                    className="flex cursor-pointer items-center gap-3 [&>svg]:size-5! group relative"
                  >
                    <item.icon className="transition-colors duration-150 z-10 relative shrink-0" />
                    <span className="truncate z-10 relative">
                      {t(item.title as Parameters<typeof t>[0])}
                    </span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
