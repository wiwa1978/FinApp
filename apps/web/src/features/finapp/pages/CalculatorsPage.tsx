"use client";

import React, { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Download, Lock, Trash2 } from "lucide-react";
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
import { CompoundFireCalculator } from "@/features/finapp/components/calculators/CompoundFireCalculator";
import { MortgageCalculator } from "@/features/finapp/components/calculators/MortgageCalculator";

function isCalculatorTab(val: string | null): val is CalculatorTabId {
  return (
    val === "cgt" ||
    val === "tob" ||
    val === "dividend" ||
    val === "fire" ||
    val === "mortgage"
  );
}

export default function CalculatorsPage() {
  const { locale } = useApp();
  const isNl = locale === "nl";
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");

  const [activeTab, setActiveTab] = useState<CalculatorTabId>(() =>
    isCalculatorTab(tabParam) ? tabParam : "cgt"
  );

  useEffect(() => {
    if (isCalculatorTab(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const { installedPluginIds, installPlugin, uninstallPlugin, hasCapability } =
    useDashboardNav();

  const installedPlugins = MARKETPLACE_PLUGINS.filter((p) =>
    installedPluginIds.includes(p.id)
  );

  useEffect(() => {
    if (
      installedPlugins.length > 0 &&
      !installedPlugins.some((p) => p.tab === activeTab)
    ) {
      setActiveTab(installedPlugins[0]!.tab);
    }
  }, [installedPlugins, activeTab]);

  const activePlugin =
    installedPlugins.find((p) => p.tab === activeTab) ??
    installedPlugins[0] ??
    MARKETPLACE_PLUGINS[0]!;
  const isInstalled = installedPluginIds.includes(activePlugin.id);
  const isUnlocked = hasCapability(activePlugin.requiredCapability);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {isNl ? "Calculatoren" : "Calculators"}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isNl
              ? "Belgische fiscale, kosten-, vermogens- en hypotheekcalculatoren. Installeer je favorieten in de zijbalk via Marketplace."
              : "Belgian tax, fee, wealth, and mortgage calculators. Install your favorites into the sidebar via Marketplace."}
          </p>
        </div>

        {installedPlugins.length > 0 && (
          <button
            type="button"
            onClick={() =>
              isInstalled
                ? uninstallPlugin(activePlugin.id)
                : installPlugin(activePlugin.id)
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              isInstalled
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 hover:bg-rose-500/10 hover:border-rose-500/40 hover:text-rose-500 dark:text-emerald-400"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200"
            }`}
          >
            {isInstalled ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>{isNl ? "Geïnstalleerd" : "Installed"}</span>
                <Trash2 className="ml-1 h-3 w-3 opacity-60" />
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>
                  {isNl ? "In zijbalk installeren" : "Install to sidebar"}
                </span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Calculator Tabs (only installed plugins) */}
      {installedPlugins.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {installedPlugins.map((plugin) => {
            const selected = plugin.tab === activeTab;
            return (
              <button
                key={plugin.id}
                type="button"
                onClick={() => setActiveTab(plugin.tab)}
                className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  selected
                    ? "border-transparent bg-neutral-900 text-white dark:bg-white dark:text-[#111211]"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
                }`}
              >
                <span>{isNl ? plugin.titleNl : plugin.titleEn}</span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </button>
            );
          })}
        </div>
      )}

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
      ) : !isUnlocked ? (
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
          {activeTab === "cgt" && <CgtCalculator isNl={isNl} />}
          {activeTab === "tob" && <TobBrokerCalculator isNl={isNl} />}
          {activeTab === "dividend" && <DividendCalculator isNl={isNl} />}
          {activeTab === "fire" && <CompoundFireCalculator isNl={isNl} />}
          {activeTab === "mortgage" && <MortgageCalculator isNl={isNl} />}
        </>
      )}
    </div>
  );
}
