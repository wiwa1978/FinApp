"use client";

import React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Download, Lock, Trash2 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useApp } from "@/features/finapp/components/AppProvider";
import { useDashboardNav } from "@/components/providers/backend-nav-provider";
import {
  MARKETPLACE_PLUGINS,
  type CalculatorTabId,
} from "@/config/marketplace-plugins";
import { CgtCalculator } from "@/features/finapp/components/calculators/CgtCalculator";
import { TobBrokerCalculator } from "@/features/finapp/components/calculators/TobBrokerCalculator";
import { DividendCalculator } from "@/features/finapp/components/calculators/DividendCalculator";
import { CompoundGrowthCalculator } from "@/features/finapp/components/calculators/CompoundGrowthCalculator";
import { CompoundFireCalculator } from "@/features/finapp/components/calculators/CompoundFireCalculator";
import { MultiAssetSimulator } from "@/features/finapp/components/calculators/MultiAssetSimulator";
import { MortgageCalculator } from "@/features/finapp/components/calculators/MortgageCalculator";

function isCalculatorTab(val: string | null): val is CalculatorTabId {
  return (
    val === "cgt" ||
    val === "tob" ||
    val === "dividend" ||
    val === "compound" ||
    val === "fire" ||
    val === "allocation" ||
    val === "mortgage"
  );
}

export default function CalculatorsPage() {
  const { locale } = useApp();
  const isNl = locale === "nl";
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const { installedPluginIds, installPlugin, uninstallPlugin, hasCapability } =
    useDashboardNav();

  const installedPlugins = MARKETPLACE_PLUGINS.filter((p) =>
    installedPluginIds.includes(p.id),
  );

  // Dedicated single-calculator view when ?tab=<id> is provided
  if (isCalculatorTab(tabParam)) {
    const activePlugin =
      MARKETPLACE_PLUGINS.find((p) => p.tab === tabParam) ??
      MARKETPLACE_PLUGINS[0]!;
    const isInstalled = installedPluginIds.includes(activePlugin.id);
    const isUnlocked = hasCapability(activePlugin.requiredCapability);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              {isNl ? activePlugin.titleNl : activePlugin.titleEn}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isNl ? activePlugin.descriptionNl : activePlugin.descriptionEn}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isInstalled) {
                uninstallPlugin(activePlugin.id);
                router.push("/extensions/calculators");
              } else {
                installPlugin(activePlugin.id);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              isInstalled
                ? "border-rose-500/30 bg-rose-500/10 text-rose-600 hover:bg-rose-500/20 dark:text-rose-400"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200"
            }`}
          >
            {isInstalled ? (
              <>
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isNl ? "Verwijderen" : "Uninstall"}</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>{isNl ? "Installeren" : "Install"}</span>
              </>
            )}
          </button>
        </div>

        {!isUnlocked ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <Lock className="h-8 w-8 text-amber-500" />
            <div className="text-base font-semibold">
              {isNl
                ? `Deze calculator vereist het ${activePlugin.suggestedTier.toUpperCase()}-pakket`
                : `This calculator requires the ${activePlugin.suggestedTier.toUpperCase()} plan`}
            </div>
            <p className="max-w-md text-xs text-slate-500">
              {isNl
                ? "Upgrade je abonnement om deze calculator en bijbehorende functies te ontgrendelen."
                : "Upgrade your subscription to unlock this calculator and its features."}
            </p>
            <Link
              href="/billing"
              className="rounded-full bg-neutral-900 px-4 py-2 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-[#111211]"
            >
              {isNl ? "Bekijk abonnementen" : "View plans"}
            </Link>
          </div>
        ) : (
          <>
            {tabParam === "cgt" && <CgtCalculator isNl={isNl} />}
            {tabParam === "tob" && <TobBrokerCalculator isNl={isNl} />}
            {tabParam === "dividend" && <DividendCalculator isNl={isNl} />}
            {tabParam === "compound" && <CompoundGrowthCalculator isNl={isNl} />}
            {tabParam === "fire" && <CompoundFireCalculator isNl={isNl} />}
            {tabParam === "allocation" && <MultiAssetSimulator isNl={isNl} />}
            {tabParam === "mortgage" && <MortgageCalculator isNl={isNl} />}
          </>
        )}
      </div>
    );
  }

  // Overview of installed calculators (when visiting /extensions/calculators without ?tab=)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">
          {isNl ? "Calculatoren" : "Calculators"}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isNl
            ? "Kies een geïnstalleerde calculator om te openen, of beheer ze via Marketplace."
            : "Select an installed calculator to open its dedicated page, or manage them via Marketplace."}
        </p>
      </div>

      {installedPlugins.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="text-base font-semibold">
            {isNl
              ? "Geen calculator-plugins geïnstalleerd"
              : "No calculator plugins installed"}
          </div>
          <p className="max-w-md text-xs text-slate-500">
            {isNl
              ? "Open het Marketplace-icoon in de bovenbalk om de gewenste calculatoren te installeren."
              : "Open the Marketplace icon in the top bar to install the calculators you want to use."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {installedPlugins.map((plugin) => (
            <div
              key={plugin.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition hover:border-emerald-500/40 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            >
              <Link href={plugin.url} className="group space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold group-hover:underline">
                    {isNl ? plugin.titleNl : plugin.titleEn}
                  </h2>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-500" />
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isNl ? plugin.descriptionNl : plugin.descriptionEn}
                </p>
              </Link>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-[var(--app-border)]">
                <Link
                  href={plugin.url}
                  className="text-xs font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  {isNl ? "Openen" : "Open"}
                </Link>
                <button
                  type="button"
                  onClick={() => uninstallPlugin(plugin.id)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-500 transition hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3 w-3" />
                  {isNl ? "Verwijderen" : "Uninstall"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
