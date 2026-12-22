"use client";

import React, { useMemo } from "react";
import {
  Calculator,
  Check,
  Coins,
  Download,
  ExternalLink,
  Flame,
  Home,
  Landmark,
  Lock,
  PieChart,
  RotateCcw,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  type DashboardNavItem,
  useDashboardNav,
} from "@/components/providers/backend-nav-provider";
import type { LockedNavDashboardItem } from "@/config/backend-navbar-dashboard";
import { MARKETPLACE_PLUGINS } from "@/config/marketplace-plugins";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";

const PLUGIN_ICONS = {
  Calculator,
  Landmark,
  Coins,
  TrendingUp,
  Flame,
  PieChart,
  Home,
} as const;

export function FinappModulesTab() {
  const t = useTranslations();
  const { locale } = useApp();
  const isNl = locale === "nl";
  const {
    allNavItems,
    lockedNavItems,
    hiddenNavUrls,
    toggleNavUrl,
    toggleNavGroup,
    resetHiddenNav,
    installedPluginIds,
    installPlugin,
    uninstallPlugin,
    hasCapability,
  } = useDashboardNav();

  const grouped = useMemo(() => {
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
    <div className="space-y-6">
      {/* Plugins & Calculators */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>
              {isNl ? "Plugins & Calculatoren" : "Plugins & Calculators"}
            </CardTitle>
            <CardDescription>
              {isNl
                ? `Installeer extra modules in je zijbalk (${installedCount}/${MARKETPLACE_PLUGINS.length} geïnstalleerd) of upgrade je abonnement voor meer functies.`
                : `Install extra modules into your sidebar (${installedCount}/${MARKETPLACE_PLUGINS.length} installed) or upgrade your plan for more features.`}
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/billing">
              {isNl ? "Abonnementen vergelijken" : "Compare plans"}
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {MARKETPLACE_PLUGINS.map((plugin) => {
              const installed = installedPluginIds.includes(plugin.id);
              const unlocked = hasCapability(plugin.requiredCapability);
              const Icon = PLUGIN_ICONS[plugin.iconKey];
              const tierBadgeCls = "bg-amber-500/15 text-amber-600 dark:text-amber-300";

              return (
                <div
                  key={plugin.id}
                  className="flex flex-col justify-between gap-4 rounded-xl border p-4 transition hover:bg-muted/30"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                          <Icon className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                          <div className="text-sm font-semibold">
                            {isNl ? plugin.titleNl : plugin.titleEn}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {isNl ? plugin.categoryNl : plugin.categoryEn}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${tierBadgeCls}`}
                            >
                              {plugin.suggestedTier}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {isNl ? plugin.descriptionNl : plugin.descriptionEn}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t pt-3">
                    {unlocked ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant={installed ? "outline" : "default"}
                          onClick={() =>
                            installed
                              ? uninstallPlugin(plugin.id)
                              : installPlugin(plugin.id)
                          }
                          className={`group h-8 text-xs ${
                            installed
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-600 dark:text-emerald-300 dark:hover:text-rose-400"
                              : ""
                          }`}
                        >
                          {installed ? (
                            <>
                              <Check className="mr-1.5 h-3.5 w-3.5 group-hover:hidden" />
                              <Trash2 className="mr-1.5 hidden h-3.5 w-3.5 group-hover:inline" />
                              <span className="group-hover:hidden">
                                {isNl ? "Geïnstalleerd" : "Installed"}
                              </span>
                              <span className="hidden group-hover:inline">
                                {isNl ? "Verwijderen" : "Uninstall"}
                              </span>
                            </>
                          ) : (
                            <>
                              <Download className="mr-1.5 h-3.5 w-3.5" />
                              {isNl ? "Installeren" : "Install"}
                            </>
                          )}
                        </Button>
                        {installed && (
                          <Button asChild variant="ghost" size="sm" className="h-8 text-xs">
                            <Link href={plugin.url}>
                              <span>{isNl ? "Openen" : "Open"}</span>
                              <ExternalLink className="ml-1.5 h-3 w-3" />
                            </Link>
                          </Button>
                        )}
                      </>
                    ) : (
                      <Button asChild size="sm" variant="secondary" className="h-8 w-full text-xs">
                        <Link href="/billing">
                          <Lock className="mr-1.5 h-3.5 w-3.5" />
                          {isNl
                            ? `Upgraden naar ${plugin.suggestedTier}`
                            : `Upgrade to ${plugin.suggestedTier}`}
                        </Link>
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Sidebar Menu Visibility */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle>
              {isNl ? "Zijbalk menu-items" : "Sidebar menu items"}
            </CardTitle>
            <CardDescription>
              {isNl
                ? "Kies welke onderdelen van je abonnement zichtbaar zijn in de linker zijbalk."
                : "Choose which unlocked items appear in your left sidebar."}
            </CardDescription>
          </div>
          {hiddenCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetHiddenNav}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
              {isNl ? "Alles tonen" : "Show all"}
            </Button>
          )}
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          {grouped.map((group) => {
            const urls = group.items.map((i) => i.url);
            const allVisible = urls.every((u) => !hiddenNavUrls.includes(u));
            const groupLabel =
              group.groupKey === "__ungrouped__"
                ? isNl
                  ? "Algemeen"
                  : "General"
                : t(group.groupKey);

            return (
              <div key={group.groupKey} className="space-y-2 rounded-xl border p-4">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {groupLabel}
                  </span>
                  {group.items.length > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleNavGroup(group.groupKey)}
                      className="text-xs font-medium text-primary hover:underline"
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

                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const visible = !hiddenNavUrls.includes(item.url);
                    return (
                      <div
                        key={item.url}
                        className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-muted/50"
                      >
                        <div className="flex items-center gap-2.5 text-sm">
                          <Icon className="h-4 w-4 text-muted-foreground" />
                          <span>{t(item.title)}</span>
                        </div>
                        <Switch
                          checked={visible}
                          onCheckedChange={() => toggleNavUrl(item.url)}
                          aria-label={t(item.title)}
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
                        <div className="flex items-center gap-2.5 text-sm text-muted-foreground">
                          <Icon className="h-4 w-4 text-muted-foreground/60" />
                          <span>{t(item.title)}</span>
                        </div>
                        <Link
                          href="/billing"
                          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition ${tierCls}`}
                        >
                          <Lock className="h-3 w-3" />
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
        </CardContent>
      </Card>
    </div>
  );
}
