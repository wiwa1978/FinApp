"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { HarvestingTipBanner } from "@/features/finapp/components/dashboard/HarvestingTipBanner";
import { KpiCards } from "@/features/finapp/components/dashboard/KpiCards";
import { PerformanceComparisonCard } from "@/features/finapp/components/dashboard/PerformanceComparisonCard";
import { PortfolioOverviewChart } from "@/features/finapp/components/dashboard/PortfolioOverviewChart";
import { RealizedSalesCard } from "@/features/finapp/components/dashboard/RealizedSalesCard";
import { UnrealizedGainsCard } from "@/features/finapp/components/dashboard/UnrealizedGainsCard";
import { AssetDetailDrawer } from "@/features/finapp/components/dashboard/AssetDetailDrawer";
import { OtherWealthSection } from "@/features/finapp/components/dashboard/OtherWealthSection";
import { SaleSimulatorModal } from "@/features/finapp/components/simulator/SaleSimulatorModal";
import { MissingMarketDataBanner } from "@/features/finapp/components/market-data/MissingMarketDataBanner";
import type { TaxEngineResult } from "@product/core";
import { formatEur } from "@product/contracts";
import {
  scopeDashboardViewModel,
  type DashboardViewModel,
} from "@/features/finapp/lib/serviceTypes";
import type { InstrumentMarketView } from "@/features/finapp/lib/serviceTypes";

function interpolate(
  template: string,
  values: Record<string, string | number>
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(values[key] ?? "")
  );
}

function formatGreetingDate(locale: "nl" | "en"): string {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat(locale === "nl" ? "nl-BE" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export default function DashboardPage() {
  const {
    locale,
    hideAmounts,
    messages,
    loading: appLoading,
    activeTaxpayerId,
    activeAccountId,
    activeTaxpayer,
    activeTaxProfile,
    accounts,
    selectedTaxYear,
    setSelectedTaxYear,
  } = useApp();

  const [loadingData, setLoadingData] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<TaxEngineResult | null>(null);
  const [viewModel, setViewModel] = useState<DashboardViewModel | null>(null);
  const [instruments, setInstruments] = useState<InstrumentMarketView[]>([]);
  const [checklistDismissed, setChecklistDismissed] = useState(false);
  const [showDetailedTax, setShowDetailedTax] = useState(false);
  const [drawerIsin, setDrawerIsin] = useState<string | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [sortBy, setSortBy] = useState<
    "name" | "value" | "today" | "gain" | "weight"
  >("value");
  const [sortAsc, setSortAsc] = useState(false);

  const fetchDashboardData = useCallback(async (year: number, taxpayerId?: string | null) => {
    setLoadingData(true);
    setError(null);
    try {
      const params = new URLSearchParams({ year: String(year) });
      if (taxpayerId) {
        params.set("taxpayerId", taxpayerId);
      }
      const [summaryRes, instRes] = await Promise.all([
        finappFetch(`/api/tax-summary?${params.toString()}`, { cache: "no-store" }),
        finappFetch("/api/instruments", { cache: "no-store" }),
      ]);
      if (!summaryRes.ok) {
        throw new Error(`Failed to load tax summary (${summaryRes.status})`);
      }
      if (!instRes.ok) {
        throw new Error(`Failed to load instruments (${instRes.status})`);
      }
      const summaryJson = (await summaryRes.json()) as {
        summary: TaxEngineResult;
        viewModel: DashboardViewModel | null;
      };
      const instJson = (await instRes.json()) as {
        instruments: InstrumentMarketView[];
      };
      setSummary(summaryJson.summary);
      setViewModel(summaryJson.viewModel);
      setInstruments(instJson.instruments);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load dashboard data"
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboardData(selectedTaxYear, activeTaxpayerId);
  }, [fetchDashboardData, selectedTaxYear, activeTaxpayerId]);

  const availableYears = useMemo(() => {
    const startYear = activeTaxProfile?.startYear ?? 2026;
    const currentYear = Math.max(2026, new Date().getFullYear());
    const yearSet = new Set<number>([startYear, currentYear, selectedTaxYear]);
    for (const yr of summary?.yearsComputed ?? []) {
      yearSet.add(yr);
    }
    return Array.from(yearSet).sort((a, b) => b - a);
  }, [summary, activeTaxProfile, selectedTaxYear]);

  const isLoading = appLoading || (loadingData && !viewModel);

  const scopedCashBalanceEur = useMemo(() => {
    return accounts
      .filter((acc) => {
        if (activeAccountId) return acc.id === activeAccountId;
        if (!activeTaxpayerId) return true;
        return acc.ownerships.some((o) => o.taxpayerId === activeTaxpayerId);
      })
      .reduce((sum, acc) => {
        const share =
          !activeAccountId && activeTaxpayerId
            ? (acc.ownerships.find((o) => o.taxpayerId === activeTaxpayerId)
                ?.ownershipShare ?? 1)
            : 1;
        return sum + (acc.cashBalanceEur ?? 0) * share;
      }, 0);
  }, [accounts, activeAccountId, activeTaxpayerId]);

  const scopedViewModel = useMemo(
    () => scopeDashboardViewModel(viewModel, activeAccountId),
    [viewModel, activeAccountId]
  );

  const greetingText = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return messages.shell.greetingMorning;
    if (hour < 18) return messages.shell.greetingAfternoon;
    return messages.shell.greetingEvening;
  }, [messages]);

  const dateLine = useMemo(() => formatGreetingDate(locale), [locale]);
  const t = messages.overview;

  const checklistTitle = useMemo(() => {
    if (!scopedViewModel) return "";
    const remaining = scopedViewModel.overview.checklist.remainingSteps;
    if (remaining <= 0) return t.checklistTitleComplete;
    if (remaining === 1) return t.checklistTitleSingular;
    return interpolate(t.checklistTitlePlural, { count: remaining });
  }, [scopedViewModel, t]);

  const progressPct = scopedViewModel
    ? Math.max(8, Math.round((scopedViewModel.overview.checklist.completedSteps / 3) * 100))
    : 0;

  return (
    <div className="space-y-6">
      {/* Greeting & Page Title (Screenshot 1) */}
      <div>
        <div className="text-xs text-slate-400">
          {dateLine} · {greetingText}
          {activeTaxpayer ? `, ${activeTaxpayer.name}` : ""}
        </div>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
          {messages.shell.portfolioOf} {activeTaxpayer?.name ?? "Demo"}
        </h1>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <MissingMarketDataBanner
        instruments={instruments}
        resolveHref="/portfolio"
      />

      {isLoading || !scopedViewModel ? (
        <div className="space-y-5">
          <div className="h-44 animate-pulse rounded-2xl border border-slate-800 bg-[var(--app-surface)]/70" />
          <div className="h-80 animate-pulse rounded-2xl border border-slate-800 bg-[var(--app-surface)]/70" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="h-24 animate-pulse rounded-xl border border-slate-800 bg-[var(--app-surface)]/70" />
            <div className="h-24 animate-pulse rounded-xl border border-slate-800 bg-[var(--app-surface)]/70" />
          </div>
        </div>
      ) : scopedViewModel.overview.holdingsCount === 0 &&
        scopedViewModel.realizedSales.length === 0 ? (
        <section className="rounded-2xl border border-slate-800/90 bg-[var(--app-surface)] p-8 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-500/15 text-blue-400">
            <Upload className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            {t.emptyCtaTitle}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-xs leading-relaxed text-slate-400">
            {t.emptyCtaDesc}
          </p>
          <div className="mt-6">
            <Link
              href="/extensions/import"
              className="inline-flex items-center gap-2 rounded-lg bg-neutral-900 px-5 py-2.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-[#111211]"
            >
              <Upload className="h-4 w-4" />
              <span>{t.emptyCtaButton}</span>
            </Link>
          </div>
        </section>
      ) : (
        <>
          {/* Onboarding Progress Checklist Card (Screenshot 1) */}
          {!checklistDismissed && (
            <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 border-l-2 border-l-blue-500 bg-[var(--app-surface)] p-6 shadow-lg">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-sm font-semibold text-white">
                  {checklistTitle}
                </h2>
                <button
                  type="button"
                  onClick={() => setChecklistDismissed(true)}
                  aria-label="Dismiss"
                  className="text-slate-500 transition hover:text-slate-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Thin Blue Progress Bar */}
              <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
                <div
                  className="h-full rounded-full bg-blue-500 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-5 space-y-4">
                {/* Step 1 */}
                <div className="flex items-start gap-3">
                  {scopedViewModel.overview.checklist.hasHoldings ? (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-400">
                      1
                    </span>
                  )}
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      {scopedViewModel.overview.checklist.hasHoldings
                        ? interpolate(t.step1Title, {
                            count: scopedViewModel.overview.holdingsCount,
                          })
                        : t.step1EmptyTitle}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {t.step1Desc}
                    </p>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="flex items-start gap-3">
                  {scopedViewModel.overview.checklist.allPricesSynced ? (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-slate-950">
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-400">
                      2
                    </span>
                  )}
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      {t.step2Title}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {t.step2Desc}
                    </p>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-[11px] font-semibold text-slate-400">
                    3
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      {t.step3Title}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {t.step3Desc}
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <Link
                        href="/extensions/simuleren?tab=TAX"
                        className="rounded-lg border border-slate-700 bg-[var(--app-surface-alt)] px-3 py-1.5 text-xs font-medium text-slate-100 transition hover:border-slate-600 hover:bg-slate-800"
                      >
                        {t.step3Action}
                      </Link>
                      <button
                        type="button"
                        onClick={() => setChecklistDismissed(true)}
                        className="text-xs font-medium text-blue-400 transition hover:text-blue-300"
                      >
                        {t.step3Later}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          )}

          {Math.abs(scopedCashBalanceEur) > 0.005 && (
            <section className="grid gap-4 rounded-2xl border border-slate-800/80 bg-[var(--app-surface)]/70 p-4 sm:grid-cols-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {locale === "nl" ? "Belegd" : "Invested"}
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                  {hideAmounts
                    ? "€ ••••"
                    : formatEur(scopedViewModel.overview.totalValueEur)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Cash
                </div>
                <div className="mt-1 font-mono text-base font-semibold text-slate-100">
                  {hideAmounts ? "€ ••••" : formatEur(scopedCashBalanceEur)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {locale === "nl" ? "Totaal vermogen" : "Total wealth"}
                </div>
                <div className="mt-1 font-mono text-base font-bold text-emerald-400">
                  {hideAmounts
                    ? "€ ••••"
                    : formatEur(
                        scopedViewModel.overview.totalValueEur +
                          scopedCashBalanceEur
                      )}
                </div>
              </div>
            </section>
          )}

          {/* Main Performance & Chart Card (Screenshot 1) */}
          <PortfolioOverviewChart
            totalValueEur={scopedViewModel.overview.totalValueEur}
            totalCostBasisEur={scopedViewModel.overview.totalCostBasisEur}
            totalReturnEur={scopedViewModel.overview.totalReturnEur}
            totalReturnPercent={scopedViewModel.overview.totalReturnPercent}
          />

          <PerformanceComparisonCard
            totalValueEur={scopedViewModel.overview.totalValueEur}
            totalReturnEur={scopedViewModel.overview.totalReturnEur}
            totalReturnPercent={scopedViewModel.overview.totalReturnPercent}
            cashBalanceEur={scopedCashBalanceEur}
          />

          {/* Bottom 2-Column Tax Summary Strip (Screenshot 1) */}
          <section className="grid gap-6 border-t border-slate-800/80 pt-5 md:grid-cols-2">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {interpolate(t.realizedCardLabel, { year: selectedTaxYear })}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-xl font-bold text-white">
                  {hideAmounts
                    ? "••••••"
                    : formatEur(scopedViewModel.kpi.netRealizedGainEur)}
                </span>
                <span className="text-xs text-slate-400">
                  {t.realizedCardUnit}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailedTax((prev) => !prev)}
                className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400 transition hover:text-slate-200"
              >
                <span>
                  {interpolate(t.realizedCardSub, {
                    tax: hideAmounts
                      ? "•••"
                      : formatEur(scopedViewModel.kpi.taxDueEur),
                  })}
                </span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="md:border-l md:border-slate-800/80 md:pl-6">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {interpolate(t.cgtCardLabel, { year: selectedTaxYear })}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-xl font-bold text-white">
                  {hideAmounts
                    ? "••••••"
                    : formatEur(scopedViewModel.kpi.remainingExemptionEur)}
                </span>
                <span className="text-xs text-slate-400">{t.cgtCardUnit}</span>
              </div>
              <Link
                href="/extensions/belastingen"
                className="mt-1 inline-flex items-center gap-1 text-xs text-slate-400 transition hover:text-slate-200"
              >
                <span>{t.cgtCardSub}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>

          {/* Sortable Je Posities Table */}
          {scopedViewModel.unrealized.holdings.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {locale === "nl" ? "Je posities" : "Your holdings"}
                </h2>
                <span className="text-xs text-slate-500">
                  {scopedViewModel.unrealized.holdings.length}{" "}
                  {locale === "nl" ? "posities" : "positions"}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                      <th className="py-2 pr-3">
                        <button
                          type="button"
                          onClick={() => {
                            setSortAsc(sortBy === "name" ? !sortAsc : true);
                            setSortBy("name");
                          }}
                          className="hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {locale === "nl" ? "Naam" : "Name"}
                        </button>
                      </th>
                      <th className="px-3 py-2 text-right">
                        {locale === "nl" ? "Koers" : "Price"}
                      </th>
                      <th className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSortAsc(sortBy === "value" ? !sortAsc : false);
                            setSortBy("value");
                          }}
                          className="hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {locale === "nl" ? "Waarde" : "Value"}
                        </button>
                      </th>
                      <th className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSortAsc(sortBy === "today" ? !sortAsc : false);
                            setSortBy("today");
                          }}
                          className="hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {locale === "nl" ? "Vandaag" : "Today"}
                        </button>
                      </th>
                      <th className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSortAsc(sortBy === "gain" ? !sortAsc : false);
                            setSortBy("gain");
                          }}
                          className="hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {locale === "nl" ? "Totaal" : "Total"}
                        </button>
                      </th>
                      <th className="py-2 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSortAsc(sortBy === "weight" ? !sortAsc : false);
                            setSortBy("weight");
                          }}
                          className="hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          {locale === "nl" ? "Gewicht" : "Weight"}
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                    {[...scopedViewModel.unrealized.holdings]
                      .map((h) => {
                        const inst = instruments.find((i) => i.isin === h.isin);
                        const prevClose = inst?.previousCloseEur ?? null;
                        const todayEur =
                          h.currentPriceEur != null && prevClose != null && prevClose > 0
                            ? (h.currentPriceEur - prevClose) * h.attributedQuantity
                            : null;
                        const todayPct =
                          h.currentPriceEur != null && prevClose != null && prevClose > 0
                            ? ((h.currentPriceEur - prevClose) / prevClose) * 100
                            : null;
                        return { ...h, todayEur, todayPct };
                      })
                      .sort((a, b) => {
                        const totalVal = scopedViewModel.unrealized.totalCurrentValueEur || 1;
                        let cmp = 0;
                        if (sortBy === "name") cmp = a.instrumentName.localeCompare(b.instrumentName);
                        else if (sortBy === "value") cmp = (a.attributedCurrentValueEur ?? 0) - (b.attributedCurrentValueEur ?? 0);
                        else if (sortBy === "today") cmp = (a.todayEur ?? 0) - (b.todayEur ?? 0);
                        else if (sortBy === "gain") cmp = (a.attributedTotalReturnEur ?? 0) - (b.attributedTotalReturnEur ?? 0);
                        else cmp = (a.attributedCurrentValueEur ?? 0) / totalVal - (b.attributedCurrentValueEur ?? 0) / totalVal;
                        return sortAsc ? cmp : -cmp;
                      })
                      .map((h) => {
                        const weightPct =
                          scopedViewModel.unrealized.totalCurrentValueEur > 0 && h.attributedCurrentValueEur != null
                            ? (h.attributedCurrentValueEur / scopedViewModel.unrealized.totalCurrentValueEur) * 100
                            : 0;
                        const gain = h.attributedTotalReturnEur ?? 0;
                        const gainPct = h.totalReturnPercent;
                        return (
                          <tr
                            key={`${h.accountId}-${h.isin}`}
                            onClick={() => setDrawerIsin(h.isin)}
                            className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-[var(--app-surface-elevated)]"
                          >
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-slate-900 dark:text-slate-100">
                                {h.instrumentName}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {h.ticker ?? h.isin} · {h.attributedQuantity.toFixed(2)} st
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-700 dark:text-slate-300">
                              {h.currentPriceEur != null
                                ? hideAmounts
                                  ? "€ ••••"
                                  : formatEur(h.currentPriceEur)
                                : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                              {h.attributedCurrentValueEur != null
                                ? hideAmounts
                                  ? "€ ••••"
                                  : formatEur(h.attributedCurrentValueEur)
                                : "—"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono">
                              {h.todayEur != null && h.todayPct != null ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <span
                                    className={
                                      h.todayEur >= 0
                                        ? "text-emerald-600 dark:text-emerald-400"
                                        : "text-rose-600 dark:text-rose-400"
                                    }
                                  >
                                    {hideAmounts
                                      ? "€ ••••"
                                      : `${h.todayEur >= 0 ? "+" : ""}${formatEur(h.todayEur)}`}
                                  </span>
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      h.todayPct >= 0
                                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                        : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                    }`}
                                  >
                                    {h.todayPct >= 0 ? "+" : ""}
                                    {h.todayPct.toFixed(2)}%
                                  </span>
                                </div>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono font-medium">
                              <div className="inline-flex items-center justify-end gap-1.5">
                                <span
                                  className={
                                    gain >= 0
                                      ? "text-emerald-600 dark:text-emerald-400"
                                      : "text-rose-600 dark:text-rose-400"
                                  }
                                >
                                  {hideAmounts
                                    ? "€ ••••"
                                    : `${gain >= 0 ? "+" : ""}${formatEur(gain)}`}
                                </span>
                                {gainPct != null && (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                      gainPct >= 0
                                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                                        : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                                    }`}
                                  >
                                    {gainPct >= 0 ? "+" : ""}
                                    {gainPct.toFixed(2)}%
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono text-slate-500">
                              {weightPct.toFixed(1)}%
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Ander vermogen (Non-listed wealth) */}
          <OtherWealthSection />

          {/* Expandable Detailed Belgian CGT Breakdown */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowDetailedTax((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 transition hover:text-slate-200"
            >
              {showDetailedTax ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
              <span>
                {showDetailedTax ? t.detailsToggleHide : t.detailsToggleShow}
              </span>
            </button>

            {showDetailedTax && (
              <div className="mt-5 space-y-6">
                <KpiCards
                  kpi={scopedViewModel.kpi}
                  taxDueTitle={messages.dashboard.taxDueCard}
                  remainingExemptionTitle={
                    messages.dashboard.remainingExemptionCard
                  }
                />

                <HarvestingTipBanner
                  tip={scopedViewModel.harvestingTip}
                  taxYear={selectedTaxYear}
                  title={messages.dashboard.harvestingBannerTitle}
                  ctaLabel={messages.dashboard.harvestingBannerCta}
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
                  totalCurrentValueEur={
                    scopedViewModel.unrealized.totalCurrentValueEur
                  }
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
                />
              </div>
            )}
          </div>
        </>
      )}

      <AssetDetailDrawer
        isin={drawerIsin}
        onClose={() => setDrawerIsin(null)}
        onSellClick={() => {
          setDrawerIsin(null);
          setSimulatorOpen(true);
        }}
      />

      <SaleSimulatorModal
        open={simulatorOpen}
        onClose={() => setSimulatorOpen(false)}
      />
    </div>
  );
}
