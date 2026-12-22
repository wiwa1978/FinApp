"use client";

import * as React from "react";
import { Lock, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  type DashboardNavItem,
  useDashboardNav,
} from "@/components/providers/backend-nav-provider";
import type { LockedNavDashboardItem } from "@/config/backend-navbar-dashboard";

export function BackendTopbarMarketplace() {
  const t = useTranslations();
  const locale = useLocale();
  const isNl = locale === "nl";
  const [open, setOpen] = React.useState(false);

  const {
    allNavItems,
    lockedNavItems,
    hiddenNavUrls,
    toggleNavUrl,
    toggleNavGroup,
    resetHiddenNav,
    installedPluginIds,
  } = useDashboardNav();

  const grouped = React.useMemo(() => {
    const list: Array<{
      groupKey: string;
      items: DashboardNavItem[];
      locked: LockedNavDashboardItem[];
    }> = [];
    const idxByKey = new Map<string, number>();

    const ensureGroup = (groupKey?: string) => {
      const key = groupKey ?? "__ungrouped__";
      let idx = idxByKey.get(key);
      if (idx === undefined) {
        idx = list.length;
        idxByKey.set(key, idx);
        list.push({ groupKey: key, items: [], locked: [] });
      }
      return list[idx]!;
    };

    for (const item of allNavItems) {
      ensureGroup(item.groupKey).items.push(item);
    }
    for (const item of lockedNavItems) {
      ensureGroup(item.groupKey).locked.push(item);
    }
    return list;
  }, [allNavItems, lockedNavItems]);

  const hiddenCount = hiddenNavUrls.length;
  const installedCount = installedPluginIds.length;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={isNl ? "Zijbalk aanpassen" : "Customize sidebar"}
          title={
            isNl
              ? "Zijbalk aanpassen & plugins beheren"
              : "Customize sidebar & manage plugins"
          }
          className="relative"
        >
          <SlidersHorizontal className="h-5 w-5" />
          {(hiddenCount > 0 || installedCount > 0) && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-88 max-w-[calc(100vw-1rem)] p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <div className="text-sm font-semibold">
              {isNl ? "Zijbalk aanpassen" : "Customize sidebar"}
            </div>
            <p className="text-xs text-muted-foreground">
              {isNl
                ? "Kies welke secties zichtbaar zijn in de zijbalk."
                : "Choose which sections appear in your sidebar."}
            </p>
          </div>
          {hiddenCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={resetHiddenNav}
              className="h-7 px-2 text-xs"
            >
              <RotateCcw className="mr-1 h-3 w-3" />
              {isNl ? "Herstellen" : "Reset"}
            </Button>
          )}
        </div>

        <div className="max-h-[360px] space-y-4 overflow-y-auto p-3">
          {grouped.map((group) => {
            const urls = group.items.map((item) => item.url);
            const allVisible = urls.every((url) => !hiddenNavUrls.includes(url));
            const groupLabel =
              group.groupKey === "__ungrouped__"
                ? isNl
                  ? "Algemeen"
                  : "General"
                : t(group.groupKey as Parameters<typeof t>[0]);

            return (
              <div key={group.groupKey} className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {groupLabel}
                  </span>
                  {group.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleNavGroup(group.groupKey)}
                      className="text-[11px] font-medium text-primary hover:underline"
                    >
                      {allVisible
                        ? isNl
                          ? "Alles verbergen"
                          : "Hide all"
                        : isNl
                          ? "Alles tonen"
                          : "Show all"}
                    </button>
                  )}
                </div>

                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const visible = !hiddenNavUrls.includes(item.url);
                    return (
                      <div
                        key={item.url}
                        className="flex items-center justify-between rounded-lg px-2 py-1.5 transition hover:bg-muted/50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              visible ? "text-foreground" : "text-muted-foreground/50"
                            }`}
                          />
                          <span
                            className={`truncate text-xs font-medium ${
                              visible
                                ? "text-foreground"
                                : "text-muted-foreground line-through"
                            }`}
                          >
                            {t(item.title as Parameters<typeof t>[0])}
                          </span>
                        </div>
                        <Switch
                          checked={visible}
                          onCheckedChange={() => toggleNavUrl(item.url)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={t(item.title as Parameters<typeof t>[0])}
                        />
                      </div>
                    );
                  })}
                  {group.locked.map((item) => {
                    const Icon = item.icon;
                    const tierCls =
                      "bg-amber-500/15 text-amber-600 hover:bg-amber-500/25 dark:text-amber-300";
                    return (
                      <div
                        key={item.url}
                        className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 opacity-80"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                          <span className="truncate text-xs font-medium text-muted-foreground">
                            {t(item.title as Parameters<typeof t>[0])}
                          </span>
                        </div>
                        <Link
                          href="/billing"
                          onClick={() => setOpen(false)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold transition ${tierCls}`}
                        >
                          <Lock className="h-2.5 w-2.5" />
                          <span>
                            {isNl
                              ? `Beschikbaar in ${item.requiredTier}`
                              : `Available in ${item.requiredTier}`}
                          </span>
                        </Link>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs">
          <Link
            href="/extensions/settings?tab=modules"
            onClick={() => setOpen(false)}
            className="font-medium text-primary hover:underline"
          >
            {isNl
              ? `Plugins & Modules (${installedCount}) →`
              : `Plugins & Modules (${installedCount}) →`}
          </Link>
          <Link
            href="/billing"
            onClick={() => setOpen(false)}
            className="text-muted-foreground hover:text-foreground hover:underline"
          >
            {isNl ? "Abonnement" : "Plans"}
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
