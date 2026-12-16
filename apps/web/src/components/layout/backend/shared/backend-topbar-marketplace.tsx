"use client";

import * as React from "react";
import { RotateCcw, Store } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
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

export function BackendTopbarMarketplace() {
  const t = useTranslations();
  const locale = useLocale();
  const isNl = locale === "nl";
  const {
    allNavItems,
    hiddenNavUrls,
    toggleNavUrl,
    toggleNavGroup,
    resetHiddenNav,
  } = useDashboardNav();

  const grouped = React.useMemo(() => {
    const list: Array<{ groupKey: string; items: DashboardNavItem[] }> = [];
    const idxByKey = new Map<string, number>();

    for (const item of allNavItems) {
      const key = item.groupKey ?? "__ungrouped__";
      const existingIdx = idxByKey.get(key);
      if (existingIdx !== undefined) {
        list[existingIdx]!.items.push(item);
      } else {
        idxByKey.set(key, list.length);
        list.push({ groupKey: key, items: [item] });
      }
    }
    return list;
  }, [allNavItems]);

  const hiddenCount = hiddenNavUrls.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={isNl ? "Marketplace & secties" : "Marketplace & sections"}
          title={isNl ? "Marketplace: secties tonen/verbergen" : "Marketplace: show or hide sections"}
          className="relative"
        >
          <Store className="h-5 w-5" />
          {hiddenCount > 0 && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <div className="text-sm font-semibold">Marketplace</div>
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
              {isNl ? "Alles" : "Reset"}
            </Button>
          )}
        </div>

        <div className="max-h-[380px] overflow-y-auto p-3 space-y-4">
          {grouped.map((group) => {
            const allGroupVisible = group.items.every(
              (item) => !hiddenNavUrls.includes(item.url),
            );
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
                  <button
                    type="button"
                    onClick={() => toggleNavGroup(group.groupKey)}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    {allGroupVisible
                      ? isNl
                        ? "Alles verbergen"
                        : "Hide all"
                      : isNl
                        ? "Alles tonen"
                        : "Show all"}
                  </button>
                </div>

                <div className="space-y-1">
                  {group.items.map((item) => {
                    const visible = !hiddenNavUrls.includes(item.url);
                    return (
                      <div
                        key={item.url}
                        onClick={() => toggleNavUrl(item.url)}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 transition hover:bg-muted/60"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <item.icon
                            className={`h-4 w-4 shrink-0 ${
                              visible ? "text-foreground" : "text-muted-foreground/50"
                            }`}
                          />
                          <span
                            className={`truncate text-xs font-medium ${
                              visible ? "text-foreground" : "text-muted-foreground line-through"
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
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
