"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { Calculator, FileDown } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { KpiCards } from "@/features/finapp/components/dashboard/KpiCards";
import { RealizedSalesCard } from "@/features/finapp/components/dashboard/RealizedSalesCard";
import { UnrealizedGainsCard } from "@/features/finapp/components/dashboard/UnrealizedGainsCard";
import { HarvestingTipBanner } from "@/features/finapp/components/dashboard/HarvestingTipBanner";
import { OptimizerSection } from "@/features/finapp/components/optimizer/OptimizerSection";
import { ScenarioPlannerSection } from "@/features/finapp/components/optimizer/ScenarioPlannerSection";
import { DividendExemptionTab } from "@/features/finapp/components/taxes/DividendExemptionTab";
import { TobTab } from "@/features/finapp/components/taxes/TobTab";
import { AangiftecheckTab } from "@/features/finapp/components/taxes/AangiftecheckTab";
import type { TaxEngineResult } from "@product/core";
import {
  scopeDashboardViewModel,
  type DashboardViewModel,
} from "@/features/finapp/lib/serviceTypes";
import type { InstrumentMarketView } from "@/features/finapp/lib/serviceTypes";

type TaxTab = "cgt" | "optimizer" | "dividends" | "tob" | "filing";

export default function BelastingenPage() {
  const {
    messages,
    locale,
    activeTaxpayerId,
    activeAccountId,
    activeTaxProfile,
    selectedTaxYear,
    setSelectedTaxYear,
  } = useApp();

  const [activeTab, setActiveTab] = useState<TaxTab>("cgt");

  useEffect(() => {
    const param = new URLSearchParams(window.location.search).get("tab");
    if (
      param === "cgt" ||
      param === "optimizer" ||
      param === "dividends" ||
      param === "tob" ||
      param === "filing"
    ) {
      setActiveTab(param);
    }
  }, []);
  const [summary, setSummary] = useState<TaxEngineResult | null>(null);
  const [viewModel, setViewModel] = useState<DashboardViewModel | null>(null);
  const [instruments, setInstruments] = useState<InstrumentMarketView[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async (year: number, taxpayerId?: string | null) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ year: String(year) });
      if (taxpayerId) {
        params.set("taxpayerId", taxpayerId);
      }
      const [summaryRes, instRes] = await Promise.all([
        finappFetch(`/api/tax-summary?${params.toString()}`, { cache: "no-store" }),
        finappFetch("/api/instruments", { cache: "no-store" }),
      ]);
      if (summaryRes.ok) {
        const json = (await summaryRes.json()) as {
          summary: TaxEngineResult;
          viewModel: DashboardViewModel | null;
        };
        setSummary(json.summary);
        setViewModel(json.viewModel);
      }
      if (instRes.ok) {
        const json = (await instRes.json()) as {
          instruments: InstrumentMarketView[];
        };
        setInstruments(json.instruments);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(selectedTaxYear, activeTaxpayerId);
  }, [loadData, selectedTaxYear, activeTaxpayerId]);

  const pdfHref = activeTaxpayerId
    ? `/api/tax-return/pdf?taxpayerId=${encodeURIComponent(activeTaxpayerId)}&year=${selectedTaxYear}`
    : `/api/tax-return/pdf?year=${selectedTaxYear}`;

  const availableYears = useMemo(() => {
    const startYear = activeTaxProfile?.startYear ?? 2026;
    const currentYear = Math.max(2026, new Date().getFullYear());
    const yearSet = new Set<number>([startYear, currentYear, selectedTaxYear]);
    for (const yr of summary?.yearsComputed ?? []) {
      yearSet.add(yr);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [summary, activeTaxProfile, selectedTaxYear]);

  const scopedViewModel = useMemo(
    () => scopeDashboardViewModel(viewModel, activeAccountId),
    [viewModel, activeAccountId]
  );

  const tabs: Array<{ id: TaxTab; label: string }> = [
    { id: "cgt", label: messages.taxesHub.tabCgt },
    { id: "dividends", label: messages.taxesHub.tabDividends },
    { id: "tob", label: messages.taxesHub.tabTob },
    { id: "filing", label: messages.taxesHub.tabFilingCheck },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
          {messages.taxesHub.heading}
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={pdfHref}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>{messages.taxesHub.downloadDossierPdf}</span>
          </a>

          <Link
            href="/extensions/simuleren"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#4169e1] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>{messages.taxesHub.simulateSaleButton}</span>
          </Link>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-6 border-b border-slate-200 dark:border-[var(--app-border)]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
              activeTab === tab.id
                ? "border-blue-500 text-slate-900 dark:text-slate-50"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === "cgt" && (
        <div className="space-y-6">
          {loading || !scopedViewModel ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
              ...
            </div>
          ) : (
            <>
              <KpiCards
                kpi={scopedViewModel.kpi}
                taxDueTitle={messages.dashboard.taxDueCard}
                remainingExemptionTitle={
                  messages.dashboard.remainingExemptionCard
                }
              />
              <RealizedSalesCard
                taxpayerId={activeTaxpayerId}
                selectedYear={selectedTaxYear}
                availableYears={availableYears}
                onYearChange={setSelectedTaxYear}
                sales={scopedViewModel.realizedSales}
                netRealizedGainEur={scopedViewModel.kpi.netRealizedGainEur}
                heading={messages.dashboard.realizedSalesHeading}
                emptyText={messages.dashboard.realizedSalesEmpty}
                pdfButtonLabel={messages.dashboard.exportTaxReturnPdf}
              />
              <UnrealizedGainsCard
                heading={messages.dashboard.unrealizedHeading}
                subtitle={messages.dashboard.unrealizedSubtitle}
                emptyText={messages.dashboard.unrealizedEmpty}
                snapshotFootnote={messages.dashboard.snapshotFootnote}
                totalCurrentValueEur={scopedViewModel.unrealized.totalCurrentValueEur}
                totalUnrealizedGainEur={
                  scopedViewModel.unrealized.totalUnrealizedGainEur
                }
                gainAboveRemainingExemptionEur={
                  scopedViewModel.unrealized.gainAboveRemainingExemptionEur
                }
                estimatedTaxEur={scopedViewModel.unrealized.estimatedTaxEur}
                hasMissingPrices={scopedViewModel.unrealized.hasMissingPrices}
                hasAnySnapshotBasis={scopedViewModel.unrealized.hasAnySnapshotBasis}
                holdings={scopedViewModel.unrealized.holdings}
                banner={
                  <HarvestingTipBanner
                    tip={scopedViewModel.harvestingTip}
                    taxYear={selectedTaxYear}
                    title={messages.dashboard.harvestingBannerTitle}
                    ctaLabel={messages.dashboard.harvestingBannerCta}
                  />
                }
              />
            </>
          )}
        </div>
      )}

      {activeTab === "optimizer" && (
        <div className="space-y-6">
          <OptimizerSection />
          <ScenarioPlannerSection />
        </div>
      )}

      {activeTab === "dividends" && <DividendExemptionTab />}

      {activeTab === "tob" && <TobTab />}

      {activeTab === "filing" && <AangiftecheckTab pdfHref={pdfHref} />}

      <p className="pt-2 text-center text-xs text-slate-400 dark:text-slate-500">
        {locale === "nl"
          ? "De berekeningen op deze pagina zijn indicatief en vormen geen fiscaal advies. Je bank of broker en je aangifte (Tax-on-Web) zijn de officiële bron."
          : "The calculations on this page are indicative and do not constitute tax advice. Your bank or broker statements and your tax return (Tax-on-Web) remain the official source."}
      </p>
    </div>
  );
}
