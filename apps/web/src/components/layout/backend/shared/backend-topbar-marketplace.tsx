"use client";

import * as React from "react";
import {
  Calculator,
  Check,
  Coins,
  Download,
  Home,
  Landmark,
  Lock,
  RotateCcw,
  Store,
  TrendingUp,
} from "lucide-react";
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
import { MARKETPLACE_PLUGINS } from "@/config/marketplace-plugins";

const PLUGIN_ICONS = {
  Calculator,
  Landmark,
  Coins,
  TrendingUp,
  Home,
} as const;

export function BackendTopbarMarketplace() {
  const t = useTranslations();
  const locale = useLocale();
  const isNl = locale === "nl";
  const [activeTab, setActiveTab] = React.useState<"plugins" | "sections">(
    "plugins",
  );
  const {
    allNavItems,
    hiddenNavUrls,
    toggleNavUrl,
    toggleNavGroup,
    resetHiddenNav,
    installedPluginIds,
    installPlugin,
    uninstallPlugin,
    hasCapability,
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
  const installedCount = installedPluginIds.length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          type="button"
          aria-label={isNl ? "Marketplace & secties" : "Marketplace & sections"}
          title={
            isNl
              ? "Marketplace: plugins installeren & secties tonen"
              : "Marketplace: install plugins & manage sections"
          }
          className="relative"
        >
          <Store className="h-5 w-5" />
          {(hiddenCount > 0 || installedCount > 0) && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="border-b border-border px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Marketplace</div>
              <p className="text-xs text-muted-foreground">
                {activeTab === "plugins"
                  ? isNl
                    ? "Installeer calculatoren in je zijbalk."
                    : "Install calculators into your sidebar."
                  : isNl
                    ? "Kies welke secties zichtbaar zijn in de zijbalk."
                    : "Choose which sections appear in your sidebar."}
              </p>
            </div>
            {activeTab === "sections" && hiddenCount > 0 && (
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

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setActiveTab("plugins")}
              className={`rounded-md px-2.5 py-1 transition ${
                activeTab === "plugins"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isNl
                ? `Plugins (${installedCount}/${MARKETPLACE_PLUGINS.length})`
                : `Plugins (${installedCount}/${MARKETPLACE_PLUGINS.length})`}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("sections")}
              className={`rounded-md px-2.5 py-1 transition ${
                activeTab === "sections"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isNl ? "Secties" : "Sections"}
            </button>
          </div>
        </div>

        {activeTab === "plugins" ? (
          <div className="max-h-[380px] overflow-y-auto p-3 space-y-2">
            {MARKETPLACE_PLUGINS.map((plugin) => {
              const installed = installedPluginIds.includes(plugin.id);
              const unlocked = hasCapability(plugin.requiredCapability);
              const Icon = PLUGIN_ICONS[plugin.iconKey];
              const tierBadgeCls =
                plugin.suggestedTier === "gold"
                  ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                  : plugin.suggestedTier === "silver"
                    ? "bg-slate-400/20 text-slate-600 dark:text-slate-300"
                    : "bg-orange-500/15 text-orange-600 dark:text-orange-300";
              return (
                <div
                  key={plugin.id}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border/70 p-2.5 transition hover:bg-muted/40"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted">
                      <Icon className="h-4 w-4 text-primary" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          href={plugin.url}
                          className="truncate text-xs font-semibold hover:underline"
                        >
                          {isNl ? plugin.titleNl : plugin.titleEn}
                        </Link>
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {isNl ? plugin.categoryNl : plugin.categoryEn}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${tierBadgeCls}`}
                        >
                          {plugin.suggestedTier}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        {isNl ? plugin.descriptionNl : plugin.descriptionEn}
                      </p>
                    </div>
                  </div>

                  {unlocked ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={installed ? "secondary" : "default"}
                      onClick={() =>
                        installed
                          ? uninstallPlugin(plugin.id)
                          : installPlugin(plugin.id)
                      }
                      className="h-7 shrink-0 px-2.5 text-[11px]"
                    >
                      {installed ? (
                        <>
                          <Check className="mr-1 h-3 w-3 text-emerald-500" />
                          {isNl ? "Geïnstalleerd" : "Installed"}
                        </>
                      ) : (
                        <>
                          <Download className="mr-1 h-3 w-3" />
                          {isNl ? "Installeer" : "Install"}
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      asChild
                      size="sm"
                      variant="outline"
                      className="h-7 shrink-0 px-2.5 text-[11px]"
                    >
                      <Link href="/billing">
                        <Lock className="mr-1 h-3 w-3" />
                        {isNl ? "Upgrade" : "Upgrade"}
                      </Link>
                    </Button>
                  )}
                </div>
              );
            })}

            <div className="pt-1 text-center">
              <Link
                href="/extensions/calculators"
                className="text-[11px] font-medium text-primary hover:underline"
              >
                {isNl
                  ? "Alle calculatoren openen →"
                  : "Open all calculators →"}
              </Link>
            </div>
          </div>
        ) : (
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
        )}
      </PopoverContent>
    </Popover>
  );
}
