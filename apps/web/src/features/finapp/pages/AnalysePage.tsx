"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import { Check, ChevronDown, ChevronRight, Info, Lightbulb } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatDate, formatEur } from "@product/contracts";
import type { AnalyticsResult, RiskTier } from "@product/core";
import {
  ALLOCATION_PALETTE,
  AllocationDonut,
  BrokerIcon,
  CompanyAvatar,
  getCurrencyColor,
  InstrumentAvatar,
} from "@/features/finapp/components/analyse/AnalyseWidgets";

function fmtPct(pct: number, decimals = 2, signed = false): string {
  const norm = Object.is(pct, -0) ? 0 : pct;
  const fixed = Math.abs(norm).toFixed(decimals).replace(".", ",");
  if (norm < 0) return `-${fixed}%`;
  if (signed && norm > 0) return `+${fixed}%`;
  return `${fixed}%`;
}

function fmtDecimal(val: number, decimals = 2): string {
  return val.toFixed(decimals).replace(".", ",");
}

function riskTierMeta(
  tier: RiskTier,
  isNl: boolean
): { dots: number; label: string } {
  switch (tier) {
    case "DEFENSIEF":
      return { dots: 1, label: isNl ? "Defensief" : "Defensive" };
    case "NEUTRAAL":
      return { dots: 2, label: isNl ? "Neutraal" : "Neutral" };
    case "OFFENSIEF":
      return { dots: 3, label: isNl ? "Offensief" : "Growth" };
    case "SPECULATIEF":
      return { dots: 4, label: isNl ? "Speculatief" : "Aggressive" };
  }
}

function volatilityDescription(vol: number | null, isNl: boolean): string {
  if (vol === null) return isNl ? "Onvoldoende koershistorie" : "Insufficient history";
  if (vol < 10) {
    return isNl ? "Lager dan een wereldwijde ETF" : "Lower than a global ETF";
  }
  if (vol < 18) {
    return isNl
      ? "Ongeveer zoals een wereldwijde ETF"
      : "Similar to a global ETF";
  }
  if (vol < 30) {
    return isNl ? "Hoger dan een wereldwijde ETF" : "Higher than a global ETF";
  }
  return isNl ? "Sterk beweeglijk profiel" : "Highly volatile profile";
}

function betaDescription(beta: number | null, isNl: boolean): string {
  if (beta === null) return isNl ? "Onvoldoende koershistorie" : "Insufficient history";
  if (beta < 0.85) {
    return isNl
      ? "Beweegt minder sterk dan de wereldmarkt"
      : "Moves less strongly than the global market";
  }
  if (beta <= 1.15) {
    return isNl
      ? "Beweegt ongeveer even sterk als de wereldmarkt"
      : "Moves roughly in line with the global market";
  }
  return isNl
    ? "Beweegt sterker dan de wereldmarkt"
    : "Moves more strongly than the global market";
}

function shortInstrumentName(name: string): string {
  return name.replace(/\s+UCITS\s+ETF.*$/i, "").trim() || name;
}

export default function AnalysePage() {
  const { activeTaxpayerId, activeAccountId, hideAmounts, locale } = useApp();
  const isNl = locale === "nl";

  const [analytics, setAnalytics] = useState<AnalyticsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [allocTab, setAllocTab] = useState<"type" | "sector" | "region">("type");
  const [fxTab, setFxTab] = useState<"distribution" | "effect">("distribution");
  const [feeFilter, setFeeFilter] = useState<"all" | "active" | "sold">("all");
  const [expandedFeeKeys, setExpandedFeeKeys] = useState<Record<string, boolean>>({});

  function toggleFeeRow(key: string) {
    setExpandedFeeKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    if (activeAccountId) params.set("accountId", activeAccountId);
    setLoading(true);
    finappFetch(`/api/analytics?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { analytics?: AnalyticsResult } | null) => {
        setAnalytics(json?.analytics ?? null);
      })
      .finally(() => setLoading(false));
  }, [activeTaxpayerId, activeAccountId]);

  const fmtEur = (n: number, opts?: { signed?: boolean; decimals?: number }) =>
    hideAmounts ? "€ ••••" : formatEur(n, opts);

  if (loading || !analytics) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {isNl ? "Analyse" : "Analysis"}
        </h1>
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          {isNl ? "Analyse laden..." : "Loading analytics..."}
        </div>
      </div>
    );
  }

  const { summary, riskProfile, dailyMovers, allocation, concentration, etfXray, fees } =
    analytics;

  const tierInfo = riskTierMeta(riskProfile.riskTier, isNl);

  const allocRows =
    allocTab === "type"
      ? allocation.byType
      : allocTab === "sector"
        ? allocation.bySector
        : allocation.byRegion;

  const currencyRows = allocation.byCurrency;
  const currencyColors = currencyRows.map((row, idx) =>
    getCurrencyColor(row.name, idx)
  );
  const foreignCurrencyRows = currencyRows.filter((c) => c.name !== "EUR");
  const foreignExposurePct = foreignCurrencyRows.reduce(
    (sum, c) => sum + c.weightPct,
    0
  );
  const foreignExposureEur = foreignCurrencyRows.reduce(
    (sum, c) => sum + c.valueEur,
    0
  );

  const filteredFeeRows = fees.perInstrument.filter((row) => {
    if (feeFilter === "active") return row.isActive;
    if (feeFilter === "sold") return !row.isActive;
    return true;
  });

  const cardClass =
    "rounded-2xl border border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]";

  return (
    <div className="space-y-5 pb-10">
      {/* Page Title */}
      <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
        {isNl ? "Analyse" : "Analysis"}
      </h1>

      {/* 1. Top Summary Strip (single card, 4 columns) */}
      <section className={`${cardClass} p-5`}>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {/* Winst/verlies totaal */}
          <div className="relative">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{isNl ? "Winst/verlies totaal" : "Total P&L"}</span>
              <span
                title={
                  isNl
                    ? "Totaal rendement: ongerealiseerde winst op huidige posities + gerealiseerde winst op verkopen + netto ontvangen dividenden."
                    : "Total return: unrealized gains on open holdings + realized gains on sales + net dividends received."
                }
                className="cursor-help text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <Info className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
              <span
                className={`text-2xl font-bold tabular-nums ${
                  summary.totalPnlEur >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {fmtEur(summary.totalPnlEur, { signed: true })}
              </span>
              <span
                className={`text-xs font-semibold tabular-nums ${
                  summary.totalPnlPct >= 0
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }`}
              >
                {fmtPct(summary.totalPnlPct, 2, true)}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {isNl ? "In bezit" : "Open"}{" "}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {fmtEur(summary.unrealizedPnlEur, { signed: true })}
                </span>
              </span>
              <span>
                {isNl ? "Verkocht" : "Sold"}{" "}
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {fmtEur(summary.realizedPnlEur, { signed: true })}
                </span>
              </span>
            </div>
          </div>

          {/* Rendement dit jaar */}
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Rendement dit jaar" : "Return this year"}
            </div>
            <div
              className={`mt-1.5 text-2xl font-bold tabular-nums ${
                (summary.ytdReturnPct ?? 0) >= 0
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-rose-600 dark:text-rose-400"
              }`}
            >
              {summary.ytdReturnPct !== null
                ? fmtPct(summary.ytdReturnPct, 2, true)
                : "—"}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {isNl
                ? "sinds 1 januari, incl. dividend"
                : "since Jan 1, incl. dividends"}
            </div>
          </div>

          {/* Ingelegd */}
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Ingelegd" : "Invested"}
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fmtEur(summary.totalCostBasisEur)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {isNl ? "aankoopwaarde" : "purchase cost basis"}
            </div>
          </div>

          {/* Dividend dit jaar */}
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Dividend dit jaar" : "Dividends this year"}
            </div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fmtEur(summary.dividendsThisYearEur)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {isNl ? "netto ontvangen" : "net received"}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Risicoprofiel + Stijgers en dalers */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Risicoprofiel */}
        <section className={`${cardClass} flex flex-col justify-between p-5`}>
          <div>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isNl ? "Risicoprofiel" : "Risk profile"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isNl ? "Van je portfolio" : "Of your portfolio"}
                </p>
              </div>
              <span
                title={
                  isNl
                    ? "Berekend op basis van dagelijkse koersschommelingen over de afgelopen periode t.o.v. de MSCI World benchmark."
                    : "Computed from daily price volatility and covariance against the MSCI World benchmark."
                }
                className="cursor-help text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <Info className="h-4 w-4" />
              </span>
            </div>

            {riskProfile.shockDrop10PctEstimate !== null && (
              <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[#5b7bf0]/40 bg-[#5b7bf0]/10 px-3.5 py-2.5 text-xs text-blue-700 dark:text-[#9eb4ff]">
                <Lightbulb className="h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  {isNl
                    ? `Bij een marktdaling van 10%, daalt jouw portfolio gemiddeld ${fmtDecimal(riskProfile.shockDrop10PctEstimate, 1)}%.`
                    : `In a 10% market drop, your portfolio drops approximately ${fmtDecimal(riskProfile.shockDrop10PctEstimate, 1)}%.`}
                </span>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-6">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isNl ? "Beweeglijkheid" : "Volatility"}
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {riskProfile.annualizedVolatilityPct !== null
                      ? `${Math.round(riskProfile.annualizedVolatilityPct)}%`
                      : "—"}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {isNl ? "per jaar" : "per year"}
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {volatilityDescription(riskProfile.annualizedVolatilityPct, isNl)}
                </p>
              </div>

              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {isNl
                    ? "Meebewegen met de markt (bèta)"
                    : "Market sensitivity (beta)"}
                </div>
                <div className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {riskProfile.betaVsMsciWorld !== null
                    ? fmtDecimal(riskProfile.betaVsMsciWorld, 2)
                    : "—"}
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  {betaDescription(riskProfile.betaVsMsciWorld, isNl)}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Risiconiveau" : "Risk level"}
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4].map((dot) => (
                  <span
                    key={dot}
                    className={`h-3 w-3 rounded-full ${
                      dot <= tierInfo.dots
                        ? "bg-[#7b93f5]"
                        : "bg-slate-200 dark:bg-[var(--app-surface-elevated)]"
                    }`}
                  />
                ))}
              </div>
              <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-elevated)] dark:text-slate-200">
                {tierInfo.label}
              </span>
            </div>
          </div>
        </section>

        {/* Stijgers en dalers */}
        <section className={`${cardClass} p-5`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isNl ? "Stijgers en dalers" : "Gainers & losers"}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "vandaag" : "today"}
            </span>
          </div>

          {/* STIJGERS */}
          <div className="mt-4">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "Stijgers" : "Gainers"}
            </div>
            {dailyMovers.gainers.length === 0 ? (
              <div className="mt-2 text-xs text-slate-500">—</div>
            ) : (
              <div className="mt-2 space-y-2.5">
                {dailyMovers.gainers.map((m) => (
                  <div
                    key={m.isin}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <InstrumentAvatar name={m.name} ticker={m.ticker} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {m.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {m.ticker ?? m.isin}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        {fmtPct(m.changePct, 2, true)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {fmtEur(m.changeEur, { signed: true })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* DALERS */}
          <div className="mt-5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              {isNl ? "Dalers" : "Losers"}
            </div>
            {dailyMovers.losers.length === 0 ? (
              <div className="mt-2 text-xs text-slate-500">—</div>
            ) : (
              <div className="mt-2 space-y-2.5">
                {dailyMovers.losers.map((m) => (
                  <div
                    key={m.isin}
                    className="flex items-center justify-between gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <InstrumentAvatar name={m.name} ticker={m.ticker} />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {m.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {m.ticker ?? m.isin}
                        </div>
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                        {fmtPct(m.changePct, 2, true)}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {fmtEur(m.changeEur, { signed: true })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 3. Spreiding (full width, donut + horizontal bars) */}
      <section className={`${cardClass} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isNl ? "Spreiding" : "Allocation"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Van je portfolio" : "Of your portfolio"}
            </p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg">
            {(
              [
                { id: "type", label: "Type" },
                { id: "sector", label: isNl ? "Sectoren" : "Sectors" },
                { id: "region", label: isNl ? "Regio" : "Region" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setAllocTab(tab.id)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  allocTab === tab.id
                    ? "border-[#5b7bf0] bg-[#5b7bf0] text-white"
                    : "border-slate-200 bg-transparent text-slate-600 hover:bg-slate-100 dark:border-[var(--app-border)] dark:text-slate-300 dark:hover:bg-[var(--app-surface-elevated)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid items-center gap-8 md:grid-cols-[240px_1fr]">
          <AllocationDonut
            rows={allocRows}
            colors={ALLOCATION_PALETTE}
            fmtEur={(n) => fmtEur(n)}
            size={190}
          />

          <div className="space-y-3.5">
            {allocRows.length === 0 ? (
              <p className="text-xs text-slate-500">
                {isNl ? "Geen posities gevonden." : "No holdings found."}
              </p>
            ) : (
              allocRows.map((row, idx) => {
                const color =
                  ALLOCATION_PALETTE[idx % ALLOCATION_PALETTE.length]!;
                return (
                  <div key={row.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-4 text-xs">
                      <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: color }}
                        />
                        <span>{row.name}</span>
                      </div>
                      <div className="flex items-baseline gap-2.5 tabular-nums">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {fmtEur(row.valueEur)}
                        </span>
                        <span className="w-14 text-right text-slate-500 dark:text-slate-400">
                          {fmtPct(row.weightPct, 2)}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(1, row.weightPct))}%`,
                          backgroundColor: color,
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>

      {/* 4. Concentratierisico + Valutablootstelling */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Concentratierisico */}
        <section className={`${cardClass} p-5`}>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {isNl ? "Concentratierisico" : "Concentration risk"}
          </h2>

          {/* Callout boxes */}
          <div className="mt-4 space-y-2.5">
            {concentration.topPosition && concentration.topPosition.weightPct >= 25 && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[#5b7bf0]/40 bg-[#5b7bf0]/10 px-3.5 py-2.5 text-xs leading-relaxed text-blue-800 dark:text-[#9eb4ff]">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  {concentration.topPosition.isEtf
                    ? isNl
                      ? `${shortInstrumentName(concentration.topPosition.name)} maakt ${Math.round(concentration.topPosition.weightPct)}% van je portfolio uit. Omdat het een ETF is, is dat bedrag zelf al over veel bedrijven gespreid. Kijk vooral welke regio's en sectoren deze ETF volgt.`
                      : `${shortInstrumentName(concentration.topPosition.name)} makes up ${Math.round(concentration.topPosition.weightPct)}% of your portfolio. Because it is an ETF, it is already diversified across many companies. Pay attention to its underlying regions and sectors.`
                    : isNl
                      ? `${concentration.topPosition.name} maakt ${Math.round(concentration.topPosition.weightPct)}% van je portfolio uit. Een grote positie in één individueel aandeel verhoogt het concentratierisico.`
                      : `${concentration.topPosition.name} represents ${Math.round(concentration.topPosition.weightPct)}% of your portfolio, increasing single-stock concentration risk.`}
                </span>
              </div>
            )}

            {concentration.topRegion &&
              concentration.topRegion.name !== "Wereld / Onbekend" &&
              concentration.topRegion.weightPct >= 50 && (
                <div className="flex items-center gap-2.5 rounded-xl border border-[#5b7bf0]/40 bg-[#5b7bf0]/10 px-3.5 py-2.5 text-xs text-blue-800 dark:text-[#9eb4ff]">
                  <Lightbulb className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    {isNl
                      ? `${Math.round(concentration.topRegion.weightPct)}% is indirect blootgesteld aan ${concentration.topRegion.name}.`
                      : `${Math.round(concentration.topRegion.weightPct)}% is indirectly exposed to ${concentration.topRegion.name}.`}
                  </span>
                </div>
              )}
          </div>

          {/* 4 Concentration Bars */}
          <div className="mt-5 space-y-4">
            {concentration.topPosition && (
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isNl ? "Grootste positie" : "Largest position"}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {shortInstrumentName(concentration.topPosition.name)}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {Math.round(concentration.topPosition.weightPct)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-[#5b7bf0]"
                    style={{
                      width: `${Math.min(100, concentration.topPosition.weightPct)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {concentration.topCompany && (
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isNl
                    ? "Grootste bedrijf (rechtstreeks en via ETF's)"
                    : "Largest company (direct & via ETFs)"}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {concentration.topCompany.name}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {Math.round(concentration.topCompany.weightPct)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-[#5b7bf0]"
                    style={{
                      width: `${Math.min(100, Math.max(2, concentration.topCompany.weightPct))}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {concentration.topSector && (
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isNl ? "Top sector" : "Top sector"}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {concentration.topSector.name}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {Math.round(concentration.topSector.weightPct)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-[#5b7bf0]"
                    style={{
                      width: `${Math.min(100, concentration.topSector.weightPct)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {concentration.topRegion && (
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isNl ? "Top regio" : "Top region"}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {concentration.topRegion.name}
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {Math.round(concentration.topRegion.weightPct)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
                  <div
                    className="h-full rounded-full bg-[#5b7bf0]"
                    style={{
                      width: `${Math.min(100, concentration.topRegion.weightPct)}%`,
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          {concentration.emergingAsiaWeightPct < 4 && (
            <p className="mt-4 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {isNl
                ? `→ Azië - Opkomend is ondervertegenwoordigd: ${Math.round(concentration.emergingAsiaWeightPct)}% in je portfolio, tegenover ongeveer 8% in de wereldwijde aandelenmarkt.`
                : `→ Emerging Asia is underweight: ${Math.round(concentration.emergingAsiaWeightPct)}% in your portfolio vs. roughly 8% in the global equity market.`}
            </p>
          )}
        </section>

        {/* Valutablootstelling */}
        <section className={`${cardClass} p-5`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {isNl ? "Valutablootstelling" : "Currency exposure"}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {isNl
                  ? "Van je portfolio, inclusief ETF-blootstelling"
                  : "Of your portfolio, including ETF look-through"}
              </p>
            </div>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFxTab("distribution")}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  fxTab === "distribution"
                    ? "border-[#5b7bf0] bg-[#5b7bf0] text-white"
                    : "border-slate-200 bg-transparent text-slate-600 hover:bg-slate-100 dark:border-[var(--app-border)] dark:text-slate-300 dark:hover:bg-[var(--app-surface-elevated)]"
                }`}
              >
                {isNl ? "Valutaverdeling" : "Distribution"}
              </button>
              <button
                type="button"
                onClick={() => setFxTab("effect")}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                  fxTab === "effect"
                    ? "border-[#5b7bf0] bg-[#5b7bf0] text-white"
                    : "border-slate-200 bg-transparent text-slate-600 hover:bg-slate-100 dark:border-[var(--app-border)] dark:text-slate-300 dark:hover:bg-[var(--app-surface-elevated)]"
                }`}
              >
                {isNl ? "Wisselkoerseffect" : "FX sensitivity"}
              </button>
            </div>
          </div>

          {fxTab === "distribution" ? (
            <div className="mt-6 grid items-center gap-6 sm:grid-cols-[170px_1fr]">
              <AllocationDonut
                rows={currencyRows}
                colors={currencyColors}
                fmtEur={(n) => fmtEur(n)}
                size={165}
              />

              <div className="space-y-2.5">
                {currencyRows.map((row, idx) => {
                  const color = currencyColors[idx]!;
                  return (
                    <div key={row.name} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: color }}
                          />
                          <span>{row.name}</span>
                        </div>
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {fmtEur(row.valueEur)}
                          </span>
                          <span className="w-12 text-right text-[11px] text-slate-500 dark:text-slate-400">
                            {fmtPct(row.weightPct, 2)}
                          </span>
                        </div>
                      </div>
                      <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(1, row.weightPct))}%`,
                            backgroundColor: color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-[#5b7bf0]/40 bg-[#5b7bf0]/10 px-3.5 py-2.5 text-xs text-blue-800 dark:text-[#9eb4ff]">
                {isNl
                  ? `${fmtPct(foreignExposurePct, 1)} (${fmtEur(foreignExposureEur)}) van je portfolio is blootgesteld aan niet-EUR valuta's. Een daling van 10% van deze valuta's t.o.v. de euro kost ongeveer ${fmtEur(-foreignExposureEur * 0.1, { signed: true })}.`
                  : `${fmtPct(foreignExposurePct, 1)} (${fmtEur(foreignExposureEur)}) of your portfolio is exposed to non-EUR currencies. A 10% drop against EUR would impact value by roughly ${fmtEur(-foreignExposureEur * 0.1, { signed: true })}.`}
              </div>

              <div className="divide-y divide-slate-200 text-xs dark:divide-slate-800/80">
                <div className="grid grid-cols-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  <span>{isNl ? "Valuta" : "Currency"}</span>
                  <span className="text-right">{isNl ? "Blootstelling" : "Exposure"}</span>
                  <span className="text-right">{isNl ? "Impact ±10%" : "±10% impact"}</span>
                </div>
                {foreignCurrencyRows.slice(0, 6).map((row) => (
                  <div
                    key={row.name}
                    className="grid grid-cols-3 py-2.5 tabular-nums"
                  >
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {row.name}
                    </span>
                    <span className="text-right text-slate-600 dark:text-slate-300">
                      {fmtEur(row.valueEur)} ({fmtPct(row.weightPct, 1)})
                    </span>
                    <span className="text-right font-medium text-slate-900 dark:text-white">
                      ±{fmtEur(row.valueEur * 0.1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* 5. ETF X-ray */}
      <section className={`${cardClass} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              ETF X-ray
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isNl
                ? "Top holdings van je ETFs — automatisch bijgewerkt"
                : "Top holdings of your ETFs — automatically updated"}
            </p>
          </div>
          {etfXray.lastUpdatedAt && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-elevated)] dark:text-slate-300">
              <Check className="h-3 w-3 text-emerald-500" />
              <span>
                {isNl ? "Bijgewerkt op" : "Updated on"}{" "}
                {formatDate(etfXray.lastUpdatedAt)}
              </span>
            </span>
          )}
        </div>

        {/* 3 summary stats */}
        <div className="mt-5 grid gap-6 sm:grid-cols-3">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Aantal ETFs" : "Number of ETFs"}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {etfXray.etfCount}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Aantal bedrijven" : "Number of companies"}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {etfXray.estimatedCompanyCount > 0
                ? `± ${etfXray.estimatedCompanyCount.toLocaleString("nl-BE")}`
                : "—"}
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Gemiddelde kostenratio" : "Weighted TER"}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {fmtPct(etfXray.weightedTerPct, 2)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              ≈ {fmtEur(etfXray.estimatedAnnualTerEur, { decimals: 0 })}{" "}
              {isNl ? "per jaar" : "per year"}
            </div>
          </div>
        </div>

        {/* Top 10 Companies Table */}
        <div className="mt-6">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {isNl
              ? "Top 10 bedrijven: rechtstreeks en via je ETF's samen"
              : "Top 10 companies: direct and via your ETFs combined"}
          </div>

          {etfXray.topUnderlyingCompanies.length === 0 ? (
            <p className="mt-4 text-xs text-slate-500">
              {isNl
                ? "Nog geen onderliggende ETF-holdings gecached. Klik op 'Vernieuwen' op het Overzicht."
                : "No underlying ETF holdings cached yet. Click Refresh on Overview."}
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-medium text-slate-500 dark:border-[var(--app-border)] dark:text-slate-400">
                    <th className="pb-2.5 font-medium">
                      {isNl ? "Naam" : "Name"}
                    </th>
                    <th className="pb-2.5 text-center font-medium">
                      {isNl ? "Gewicht in portfolio" : "Portfolio weight"}
                    </th>
                    <th className="pb-2.5 text-right font-medium">Via</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {etfXray.topUnderlyingCompanies.map((c) => (
                    <tr
                      key={c.name}
                      className="transition-colors hover:bg-slate-50/70 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <CompanyAvatar name={c.name} symbol={c.symbol} />
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                              {c.name}
                            </div>
                            {c.symbol && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                {c.symbol}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-center font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {fmtPct(c.totalWeightPct, 2)}
                      </td>
                      <td className="py-3 text-right tabular-nums">
                        <div className="space-y-0.5 text-[11px]">
                          {c.contributions.map((src) => (
                            <div key={src.source}>
                              <span className="text-slate-500 dark:text-slate-400">
                                {src.source}{" "}
                              </span>
                              <span className="font-medium text-slate-800 dark:text-slate-200">
                                {fmtPct(src.weightPct, 2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* 6. Transactiekosten */}
      <section className={`${cardClass} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isNl ? "Transactiekosten" : "Transaction fees"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {isNl
                ? "Overzicht van alle betaalde transactiekosten"
                : "Overview of all paid transaction fees"}
            </p>
          </div>
          <div className="text-right tabular-nums">
            <div className="text-2xl font-bold text-slate-900 dark:text-white">
              {fmtEur(fees.totalAllFeesEur)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {fmtPct(fees.feesPctOfInvested, 3)}{" "}
              {isNl ? "van geïnvesteerd kapitaal" : "of invested capital"}
            </div>
          </div>
        </div>

        {/* 3 Filter / Summary Cards */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setFeeFilter("active")}
            className={`rounded-xl border p-4 text-left transition-colors ${
              feeFilter === "active"
                ? "border-[#5b7bf0] bg-[#5b7bf0]/10"
                : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:hover:border-[var(--app-text-muted)]"
            }`}
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Actieve posities" : "Active positions"}
            </div>
            <div
              className={`mt-1.5 text-lg font-bold tabular-nums ${
                feeFilter === "active"
                  ? "text-[#5b7bf0] dark:text-[#7b93f5]"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {fmtEur(fees.activeFeesEur)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {fees.activeTransactionCount}{" "}
              {isNl ? "transacties" : "transactions"}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFeeFilter("sold")}
            className={`rounded-xl border p-4 text-left transition-colors ${
              feeFilter === "sold"
                ? "border-[#5b7bf0] bg-[#5b7bf0]/10"
                : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:hover:border-[var(--app-text-muted)]"
            }`}
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Verkochte posities" : "Sold positions"}
            </div>
            <div
              className={`mt-1.5 text-lg font-bold tabular-nums ${
                feeFilter === "sold"
                  ? "text-[#5b7bf0] dark:text-[#7b93f5]"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {fmtEur(fees.soldFeesEur)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {fees.soldTransactionCount}{" "}
              {isNl ? "transacties" : "transactions"}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFeeFilter("all")}
            className={`rounded-xl border p-4 text-left transition-colors ${
              feeFilter === "all"
                ? "border-[#5b7bf0] bg-[#5b7bf0]/10"
                : "border-slate-200 bg-slate-50/70 hover:border-slate-300 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:hover:border-[var(--app-text-muted)]"
            }`}
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {isNl ? "Totaal betaald" : "Total paid"}
            </div>
            <div
              className={`mt-1.5 text-lg font-bold tabular-nums ${
                feeFilter === "all"
                  ? "text-[#5b7bf0] dark:text-[#7b93f5]"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {fmtEur(fees.totalAllFeesEur)}
            </div>
            <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {fmtPct(fees.feesPctOfInvested, 3)}{" "}
              {isNl ? "van kapitaal" : "of capital"}
            </div>
          </button>
        </div>

        {/* PER BELEGGING table */}
        <div className="mt-6">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {isNl ? "Per belegging" : "Per holding"}
          </div>

          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-[var(--app-border)]">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-400">
                  <th className="px-4 py-3">{isNl ? "Instrument" : "Instrument"}</th>
                  <th className="px-4 py-3 text-right">
                    {isNl ? "Investering" : "Invested"}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {isNl ? "Kosten" : "Fees"}
                  </th>
                  <th className="px-4 py-3 text-right">
                    {isNl ? "% van inv." : "% of inv."}
                  </th>
                  <th className="px-4 py-3 text-right">Broker</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredFeeRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-6 text-center text-xs text-slate-500"
                    >
                      {isNl
                        ? "Geen transacties voor deze selectie."
                        : "No transactions for this filter."}
                    </td>
                  </tr>
                ) : (
                  filteredFeeRows.map((row) => {
                    const hasPartials = Boolean(row.partials && row.partials.length > 1);
                    const isExpanded = Boolean(expandedFeeKeys[row.key]);
                    const partialCount = row.partials?.length ?? 0;
                    const partialBadgeLabel =
                      row.partialsKind === "fills"
                        ? isNl
                          ? `${partialCount} deeluitvoeringen`
                          : `${partialCount} partial fills`
                        : isNl
                          ? `${partialCount} FIFO-lots`
                          : `${partialCount} FIFO lots`;

                    return (
                      <React.Fragment key={row.key}>
                        <tr
                          onClick={hasPartials ? () => toggleFeeRow(row.key) : undefined}
                          className={`transition-colors hover:bg-slate-50/70 dark:hover:bg-[var(--app-surface-elevated)] ${
                            hasPartials ? "cursor-pointer" : ""
                          }`}
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              {hasPartials ? (
                                <button
                                  type="button"
                                  aria-label={isExpanded ? "Collapse" : "Expand"}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleFeeRow(row.key);
                                  }}
                                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-700/60 dark:hover:text-slate-200"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  ) : (
                                    <ChevronRight className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              ) : (
                                <span className="w-5 shrink-0" />
                              )}
                              <InstrumentAvatar name={row.name} ticker={row.ticker} />
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                  {row.name}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span>{row.ticker ?? row.isin}</span>
                                  {!row.isActive && (
                                    <span className="font-medium text-rose-500 dark:text-rose-400">
                                      {isNl ? "Verkocht" : "Sold"}
                                    </span>
                                  )}
                                  {hasPartials && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-[var(--app-surface-elevated)] dark:text-slate-300">
                                      {partialBadgeLabel}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-medium tabular-nums text-slate-700 dark:text-slate-200">
                            {fmtEur(row.investedEur)}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-semibold tabular-nums ${
                              row.feesEur > 0
                                ? "text-rose-600 dark:text-rose-400"
                                : "text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {fmtEur(row.feesEur)}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-slate-500 dark:text-slate-400">
                            {fmtPct(row.feePct, 3)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <BrokerIcon broker={row.broker} />
                          </td>
                        </tr>
                        {hasPartials &&
                          isExpanded &&
                          row.partials!.map((p, idx) => (
                            <tr
                              key={`${row.key}-${p.key}`}
                              className="bg-slate-50/80 text-[11px] dark:bg-[var(--app-surface)]"
                            >
                              <td className="py-2.5 pl-14 pr-4">
                                <div className="flex flex-wrap items-center gap-2 text-slate-600 dark:text-slate-300">
                                  <span className="font-medium text-slate-700 dark:text-slate-200">
                                    {row.partialsKind === "fills"
                                      ? isNl
                                        ? `Deeluitvoering #${idx + 1}`
                                        : `Partial fill #${idx + 1}`
                                      : isNl
                                        ? `FIFO-lot ${formatDate(p.date)}`
                                        : `FIFO lot ${formatDate(p.date)}`}
                                  </span>
                                  <span className="text-slate-400">·</span>
                                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                                    {p.quantity} × {fmtEur(p.unitPriceEur)}
                                  </span>
                                  {row.partialsKind === "fills" && (
                                    <>
                                      <span className="text-slate-400">·</span>
                                      <span className="text-slate-500 dark:text-slate-400">
                                        {formatDate(p.date)}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums text-slate-600 dark:text-slate-300">
                                {fmtEur(p.investedEur)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-medium tabular-nums ${
                                  p.feesEur > 0
                                    ? "text-rose-600 dark:text-rose-400"
                                    : "text-slate-500 dark:text-slate-400"
                                }`}
                              >
                                {fmtEur(p.feesEur)}
                              </td>
                              <td className="px-4 py-2.5 text-right tabular-nums text-slate-500 dark:text-slate-400">
                                {fmtPct(p.feePct, 3)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-slate-400">
                                —
                              </td>
                            </tr>
                          ))}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
