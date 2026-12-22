"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowLeftRight,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  buildMonthAxisTicks,
  formatChartAxisDate,
  formatChartTooltipDate,
  formatEur,
  formatPercent,
} from "@product/contracts";
import {
  buildPortfolioChartSeries,
  type ChartDisplayMode,
  type ChartTimeframe,
} from "@/features/finapp/lib/serviceTypes";
import {
  computeTimeframePerformance,
  type BenchmarkSeriesPoint,
  type PortfolioHistoryPoint,
} from "@product/core";
import {
  PortfolioChartTooltip,
  SeriesChartTooltip,
} from "@/features/finapp/components/charts/ChartTooltip";

interface PortfolioOverviewChartProps {
  totalValueEur: number;
  totalCostBasisEur: number;
  totalReturnEur: number;
  totalReturnPercent: number;
}

const TIMEFRAMES: ChartTimeframe[] = ["1D", "1W", "1M", "1J", "YTD", "ALL"];
const ASSET_TYPE_FILTERS = [
  { id: "STOCK", nl: "Aandelen", en: "Stocks" },
  { id: "ETF_ACC_NON_BE", nl: "ETF (Kap. Niet-BE)", en: "ETF (Acc Non-BE)" },
  { id: "ETF_ACC_BE", nl: "ETF (Kap. BE)", en: "ETF (Acc BE)" },
  { id: "ETF_DIST", nl: "ETF (Dist.)", en: "ETF (Dist.)" },
  { id: "CRYPTO", nl: "Crypto", en: "Crypto" },
  { id: "BOND", nl: "Obligaties", en: "Bonds" },
  { id: "COMMODITY", nl: "Grondstoffen", en: "Commodities" },
];

export function PortfolioOverviewChart({
  totalValueEur,
  totalCostBasisEur,
  totalReturnEur,
  totalReturnPercent,
}: PortfolioOverviewChartProps) {
  const {
    messages,
    hideAmounts,
    locale,
    accounts,
    activeTaxpayerId,
    activeAccountId,
  } = useApp();
  const t = messages.overview;
  const isNl = locale === "nl";

  const [timeframe, setTimeframe] = useState<ChartTimeframe>("YTD");
  const [mode, setMode] = useState<ChartDisplayMode>("VALUE");
  const [returnMethod, setReturnMethod] = useState<"TWR" | "MWRR">("TWR");
  const [inclDividend, setInclDividend] = useState(true);
  const [historyPoints, setHistoryPoints] = useState<PortfolioHistoryPoint[]>([]);
  const [benchmarks, setBenchmarks] = useState<BenchmarkSeriesPoint[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [compareOpen, setCompareOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [selectedAssetTypes, setSelectedAssetTypes] = useState<string[]>([]);
  const [analyticsBreakdown, setAnalyticsBreakdown] = useState<{
    unrealizedPnlEur: number;
    realizedPnlEur: number;
    netDividendsEur: number;
    totalBrokerFeesEur: number;
    totalTobEur: number;
    totalFxFeesEur: number;
    totalAllFeesEur: number;
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    if (activeAccountId) params.set("accountId", activeAccountId);
    let cancelled = false;
    finappFetch(`/api/analytics?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.analytics) return;
        const s = json.analytics.summary;
        const f = json.analytics.fees;
        if (s && f) {
          setAnalyticsBreakdown({
            unrealizedPnlEur: s.unrealizedPnlEur ?? 0,
            realizedPnlEur: s.realizedPnlEur ?? 0,
            netDividendsEur: s.netDividendsEur ?? 0,
            totalBrokerFeesEur: f.totalBrokerFeesEur ?? 0,
            totalTobEur: f.totalTobEur ?? 0,
            totalFxFeesEur: f.totalFxFeesEur ?? 0,
            totalAllFeesEur: f.totalAllFeesEur ?? 0,
          });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeTaxpayerId, activeAccountId]);

  const fetchHistory = useCallback(async () => {
    const params = new URLSearchParams({ timeframe });
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    if (activeAccountId) params.set("accountId", activeAccountId);
    if (selectedAssetTypes.length > 0) {
      params.set("assetTypes", selectedAssetTypes.join(","));
    }
    try {
      const res = await finappFetch(`/api/portfolio/history?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = (await res.json()) as {
          points: PortfolioHistoryPoint[];
          benchmarks: BenchmarkSeriesPoint[];
        };
        setHistoryPoints(json.points ?? []);
        setBenchmarks(json.benchmarks ?? []);
      }
    } catch {
      // fallback to synthetic curve
    }
  }, [timeframe, activeTaxpayerId, activeAccountId, selectedAssetTypes]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  async function handleRefreshHistory() {
    setRefreshing(true);
    try {
      await finappFetch("/api/portfolio/history", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true }),
      });
      await fetchHistory();
    } finally {
      setRefreshing(false);
    }
  }

  const scopedCashBalanceEur = useMemo(() => {
    return accounts
      .filter((acc) => {
        if (activeAccountId) return acc.id === activeAccountId;
        if (!activeTaxpayerId) return true;
        return acc.ownerships.some((o) => o.taxpayerId === activeTaxpayerId);
      })
      .reduce((sum, acc) => sum + (acc.cashBalanceEur ?? 0), 0);
  }, [accounts, activeAccountId, activeTaxpayerId]);

  const chartData = useMemo(() => {
    if (historyPoints.length >= 2) {
      const baseVal = historyPoints[0]?.valueEur ?? 0;
      const cashScale =
        returnMethod === "MWRR" && scopedCashBalanceEur > 0 && baseVal > 0
          ? baseVal / (baseVal + scopedCashBalanceEur)
          : 1;
      return historyPoints.map((pt) => {
        const rawPct =
          returnMethod === "MWRR"
            ? inclDividend
              ? (pt.mwrrInclDivPct ?? pt.twrInclDivPct)
              : (pt.mwrrPct ?? pt.twrPct)
            : inclDividend
              ? pt.twrInclDivPct
              : pt.twrPct;
        return {
          label: pt.label,
          date: pt.date,
          value:
            mode === "VALUE"
              ? pt.valueEur
              : mode === "PROFIT_LOSS"
                ? pt.profitLossEur
                : rawPct * cashScale,
          baseline: mode === "VALUE" ? pt.investedEur : 0,
        };
      });
    }
    return buildPortfolioChartSeries({
      totalValueEur,
      totalCostBasisEur,
      timeframe,
      mode,
      locale,
    }).points.map((p) => ({
      label: p.label,
      date: p.label,
      value: p.value,
      baseline: mode === "VALUE" ? totalCostBasisEur : 0,
    }));
  }, [
    historyPoints,
    mode,
    inclDividend,
    totalValueEur,
    totalCostBasisEur,
    timeframe,
    locale,
  ]);

  const isMultiMonthTimeframe =
    timeframe === "YTD" || timeframe === "1J" || timeframe === "ALL";

  const xAxisTicks = useMemo(
    () =>
      isMultiMonthTimeframe
        ? buildMonthAxisTicks(chartData.map((d) => d.date))
        : undefined,
    [chartData, isMultiMonthTimeframe]
  );
  const spansMultipleYears = Boolean(xAxisTicks && xAxisTicks.length > 13);

  const benchmarkTicks = useMemo(
    () =>
      isMultiMonthTimeframe
        ? buildMonthAxisTicks(benchmarks.map((b) => b.date))
        : undefined,
    [benchmarks, isMultiMonthTimeframe]
  );
  const benchmarkSpansMultipleYears = Boolean(
    benchmarkTicks && benchmarkTicks.length > 13
  );

  const periodSummary = useMemo(
    () =>
      computeTimeframePerformance({
        points: historyPoints,
        timeframe,
        inclDividend,
        totalValueEur,
        totalReturnEur,
        totalReturnPercent,
        hasAssetTypeFilter: selectedAssetTypes.length > 0,
        returnMethod,
        cashBalanceEur: scopedCashBalanceEur,
      }),
    [
      historyPoints,
      timeframe,
      inclDividend,
      totalValueEur,
      totalReturnEur,
      totalReturnPercent,
      selectedAssetTypes.length,
      returnMethod,
      scopedCashBalanceEur,
    ]
  );

  const periodHeading = useMemo(() => {
    switch (timeframe) {
      case "1D":
        return t.performanceLabel;
      case "1W":
        return isNl ? "Prestatie afgelopen week" : "Performance past week";
      case "1M":
        return isNl ? "Prestatie afgelopen maand" : "Performance past month";
      case "1J":
        return isNl ? "Prestatie afgelopen jaar" : "Performance past year";
      case "YTD":
        return isNl ? "Prestatie dit jaar (YTD)" : "Performance YTD";
      case "ALL":
      default:
        return t.performanceTotalLabel;
    }
  }, [timeframe, isNl, t.performanceLabel, t.performanceTotalLabel]);

  const isPositive = periodSummary.deltaEur >= -0.005;
  const formattedValue = hideAmounts
    ? "€ ••••"
    : formatEur(periodSummary.valueEur);
  const formattedDeltaEur = hideAmounts
    ? "€ ••••"
    : formatEur(periodSummary.deltaEur, { signed: true });
  const formattedDeltaPct = formatPercent(Math.abs(periodSummary.deltaRatio), 2);

  const formatTick = (val: number): string => {
    if (hideAmounts && mode !== "RETURN_PCT") return "•••";
    if (mode === "RETURN_PCT") {
      return `${val.toFixed(1)}%`;
    }
    return new Intl.NumberFormat(locale === "nl" ? "nl-BE" : "en-GB", {
      style: "currency",
      currency: "EUR",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const toggleAssetType = (id: string) => {
    setSelectedAssetTypes((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:shadow-lg">
      {/* Header row */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {periodHeading}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <span className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {formattedValue}
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setBreakdownOpen((prev) => !prev)}
                title={
                  isNl
                    ? "Klik voor uitsplitsing (koerswinst, dividend, kosten)"
                    : "Click for breakdown (price gain, dividends, fees)"
                }
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold transition hover:ring-1 hover:ring-current ${
                  isPositive
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                }`}
              >
                <span>{isPositive ? "▲" : "▼"}</span>
                <span>
                  {formattedDeltaPct} ({formattedDeltaEur})
                </span>
              </button>

              {breakdownOpen && analyticsBreakdown && (
                <div className="absolute left-0 top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-700/80 bg-[var(--app-surface-alt)] p-4 text-xs shadow-2xl">
                  <div className="mb-2.5 flex items-center justify-between border-b border-slate-800 pb-2">
                    <span className="font-semibold text-slate-100">
                      {isNl
                        ? "Rendementsuitsplitsing (totaal)"
                        : "Performance breakdown (all-time)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setBreakdownOpen(false)}
                      className="text-slate-400 hover:text-slate-200"
                    >
                      ×
                    </button>
                  </div>
                  <div className="space-y-1.5 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Ongerealiseerde winst" : "Unrealized gain"}
                      </span>
                      <span
                        className={
                          analyticsBreakdown.unrealizedPnlEur >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(analyticsBreakdown.unrealizedPnlEur, {
                              signed: true,
                            })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Gerealiseerde winst" : "Realized gain"}
                      </span>
                      <span
                        className={
                          analyticsBreakdown.realizedPnlEur >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(analyticsBreakdown.realizedPnlEur, {
                              signed: true,
                            })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Ontvangen dividenden" : "Dividends received"}
                      </span>
                      <span className="text-emerald-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(analyticsBreakdown.netDividendsEur, {
                              signed: true,
                            })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Broker- & FX-kosten" : "Broker & FX fees"}
                      </span>
                      <span className="text-rose-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(
                              -(
                                analyticsBreakdown.totalBrokerFeesEur +
                                analyticsBreakdown.totalFxFeesEur
                              ),
                              { signed: true }
                            )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Beurstaks (TOB)" : "Transaction tax (TOB)"}
                      </span>
                      <span className="text-rose-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(-analyticsBreakdown.totalTobEur, {
                              signed: true,
                            })}
                      </span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-slate-800 pt-2 font-semibold">
                      <span className="font-sans text-slate-200">
                        {isNl ? "Netto resultaat" : "Net total return"}
                      </span>
                      <span
                        className={
                          analyticsBreakdown.unrealizedPnlEur +
                            analyticsBreakdown.realizedPnlEur +
                            analyticsBreakdown.netDividendsEur -
                            analyticsBreakdown.totalAllFeesEur >=
                          0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(
                              analyticsBreakdown.unrealizedPnlEur +
                                analyticsBreakdown.realizedPnlEur +
                                analyticsBreakdown.netDividendsEur -
                                analyticsBreakdown.totalAllFeesEur,
                              { signed: true }
                            )}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            <span>{t.localTrackingStatus}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleRefreshHistory()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-slate-400 ${
                refreshing ? "animate-spin" : ""
              }`}
            />
            <span>{isNl ? "Vernieuwen" : "Refresh"}</span>
          </button>

          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
            <span>{t.compareButton}</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              selectedAssetTypes.length > 0
                ? "border-blue-500 bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]"
                : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>
              {t.filterButton}
              {selectedAssetTypes.length > 0
                ? ` (${selectedAssetTypes.length})`
                : ""}
            </span>
          </button>
        </div>
      </div>

      {/* Inline Filter Bar */}
      {filterOpen && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {isNl ? "Type belegging:" : "Asset type:"}
          </span>
          {ASSET_TYPE_FILTERS.map((f) => {
            const active = selectedAssetTypes.includes(f.id);
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => toggleAssetType(f.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                  active
                    ? "bg-blue-600 text-white"
                    : "border border-slate-300 bg-white text-slate-600 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-300"
                }`}
              >
                {isNl ? f.nl : f.en}
              </button>
            );
          })}
          {selectedAssetTypes.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedAssetTypes([])}
              className="ml-auto text-[11px] font-medium text-blue-600 hover:underline dark:text-[var(--app-accent-text)]"
            >
              {isNl ? "Wissen" : "Clear"}
            </button>
          )}
        </div>
      )}

      {/* Timeframe & Mode Controls */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                timeframe === tf
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tf === "ALL" ? t.timeframeAll : tf}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]"
            title={
              isNl
                ? "TWR = beleggingsrendement (los van stortingen); MWRR = kapitaalgewogen rendement"
                : "TWR = time-weighted investment return; MWRR = money-weighted return"
            }
          >
            {(["TWR", "MWRR"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setReturnMethod(m);
                  if (mode !== "RETURN_PCT") {
                    setMode("RETURN_PCT");
                  }
                }}
                className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                  returnMethod === m
                    ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          {mode === "RETURN_PCT" && (
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={inclDividend}
                onChange={(e) => setInclDividend(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>{isNl ? "Incl. dividend" : "Incl. dividend"}</span>
            </label>
          )}

          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
            {(
              [
                { id: "VALUE", label: t.modeValue },
                { id: "PROFIT_LOSS", label: t.modeProfitLoss },
                { id: "RETURN_PCT", label: t.modeReturn },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                  mode === opt.id
                    ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Chart */}
      <div className="mt-5 h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData}>
            <defs>
              <linearGradient id="portfolioGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={isPositive ? "#10b981" : "#f43f5e"}
                  stopOpacity={0.28}
                />
                <stop
                  offset="95%"
                  stopColor={isPositive ? "#10b981" : "#f43f5e"}
                  stopOpacity={0.0}
                />
              </linearGradient>
            </defs>
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="#334155"
              strokeOpacity={0.2}
            />
            <XAxis
              dataKey="date"
              ticks={xAxisTicks}
              tickFormatter={(val) =>
                formatChartAxisDate(String(val), locale, {
                  timeframe,
                  spansMultipleYears,
                })
              }
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              minTickGap={20}
            />
            <YAxis
              tickFormatter={formatTick}
              tick={{ fontSize: 11, fill: "#64748b" }}
              tickLine={false}
              axisLine={false}
              width={66}
              domain={["auto", "auto"]}
            />
            <Tooltip
              cursor={{
                stroke: "#94a3b8",
                strokeOpacity: 0.45,
                strokeWidth: 1,
              }}
              content={
                <PortfolioChartTooltip
                  mode={mode}
                  locale={locale}
                  hideAmounts={hideAmounts}
                  investedLabel={isNl ? "Ingelegd" : "Invested"}
                  profitLossLabel={t.modeProfitLoss}
                  returnLabel={t.modeReturn}
                />
              }
            />
            {mode !== "VALUE" && (
              <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
            )}
            {mode === "VALUE" && (
              <Area
                type="monotone"
                dataKey="baseline"
                stroke="#64748b"
                strokeDasharray="4 4"
                fill="none"
                strokeWidth={1.5}
                activeDot={false}
              />
            )}
            <Area
              type="linear"
              dataKey="value"
              stroke={isPositive ? "#60a5fa" : "#f43f5e"}
              fill="url(#portfolioGrad)"
              strokeWidth={1.75}
              activeDot={{
                r: 5,
                fill: "#ffffff",
                stroke: isPositive ? "#60a5fa" : "#f43f5e",
                strokeWidth: 2.5,
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Benchmark Comparison Modal */}
      {compareOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-xs"
          onClick={() => setCompareOpen(false)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {isNl ? "Prestatievergelijking" : "Benchmark Comparison"} ({timeframe})
                </h3>
                <p className="text-xs text-slate-500">
                  {isNl
                    ? "Tijdgewogen rendement (TWR %) vergeleken met MSCI World, S&P 500 en BEL 20"
                    : "Time-weighted return (TWR %) vs. MSCI World, S&P 500, and BEL 20"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCompareOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-[var(--app-surface-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 h-72 w-full">
              {benchmarks.length >= 2 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={benchmarks}>
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#334155"
                      strokeOpacity={0.2}
                    />
                    <XAxis
                      dataKey="date"
                      ticks={benchmarkTicks}
                      tickFormatter={(val) =>
                        formatChartAxisDate(String(val), locale, {
                          timeframe,
                          spansMultipleYears: benchmarkSpansMultipleYears,
                        })
                      }
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      minTickGap={20}
                    />
                    <YAxis
                      tickFormatter={(v) => `${Number(v).toFixed(0)}%`}
                      tick={{ fontSize: 11, fill: "#64748b" }}
                      width={48}
                    />
                    <Tooltip
                      cursor={{
                        stroke: "#94a3b8",
                        strokeOpacity: 0.45,
                        strokeWidth: 1,
                      }}
                      content={
                        <SeriesChartTooltip
                          formatLabel={(label) =>
                            formatChartTooltipDate(label, locale)
                          }
                          formatValue={(v) =>
                            `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`
                          }
                        />
                      }
                    />
                    <Line
                      type="monotone"
                      dataKey="portfolioPct"
                      name={isNl ? "Jouw portefeuille" : "Your portfolio"}
                      stroke="#3b82f6"
                      strokeWidth={2.5}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="msciWorldPct"
                      name="MSCI World"
                      stroke="#10b981"
                      strokeWidth={1.8}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="sp500Pct"
                      name="S&P 500"
                      stroke="#f59e0b"
                      strokeWidth={1.8}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="bel20Pct"
                      name="BEL 20"
                      stroke="#a855f7"
                      strokeWidth={1.8}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-xs text-slate-500">
                  <p>
                    {isNl
                      ? "Nog geen benchmarkhistoriek gecached. Klik op 'Vernieuwen' om Yahoo Finance data te laden."
                      : "No benchmark history cached yet. Click Refresh to fetch Yahoo Finance history."}
                  </p>
                  <button
                    type="button"
                    onClick={() => void handleRefreshHistory()}
                    className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    {isNl ? "Historiek ophalen" : "Fetch history"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
