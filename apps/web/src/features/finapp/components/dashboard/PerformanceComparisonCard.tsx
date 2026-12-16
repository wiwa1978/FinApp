"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import {
  computeTimeframePerformance,
  type PortfolioHistoryPoint,
} from "@product/core";
import {
  getHoldingPortfolioCostBasisEur,
  type TaxEngineResult,
} from "@product/core";
import type { ChartTimeframe } from "@/features/finapp/lib/serviceTypes";
import { formatEur, formatPercent } from "@product/contracts";

interface PerformanceComparisonCardProps {
  totalValueEur: number;
  totalReturnEur: number;
  totalReturnPercent: number;
  cashBalanceEur: number;
}

type BreakdownTab = "total" | "unrealized" | "realized";

interface AnalyticsBreakdownData {
  unrealizedPnlEur: number;
  realizedPnlEur: number;
  netDividendsEur: number;
  totalBrokerFeesEur: number;
  totalTobEur: number;
  totalFxFeesEur: number;
  totalAllFeesEur: number;
}

const PERIOD_ROWS: Array<{
  id: ChartTimeframe;
  labelNl: string;
  labelEn: string;
}> = [
  { id: "1W", labelNl: "1 week geleden (1W)", labelEn: "1 week (1W)" },
  { id: "1M", labelNl: "1 maand geleden (1M)", labelEn: "1 month (1M)" },
  { id: "YTD", labelNl: "Vanaf begin dit jaar (YTD)", labelEn: "Year-to-date (YTD)" },
  { id: "1J", labelNl: "1 jaar geleden (1J)", labelEn: "1 year (1Y)" },
  { id: "ALL", labelNl: "Maximaal (Max)", labelEn: "All-time (Max)" },
];

function computePeriodFromAllPoints(
  allPoints: PortfolioHistoryPoint[],
  timeframe: ChartTimeframe,
  totalValueEur: number,
  totalReturnEur: number,
  totalReturnPercent: number,
  cashBalanceEur: number
) {
  if (allPoints.length < 2) {
    return {
      deltaEur: totalReturnEur,
      twrRatio: totalReturnPercent / 100,
      mwrrRatio: totalReturnPercent / 100,
      startDate: null as string | null,
      endDate: null as string | null,
      startValueEur: totalValueEur - totalReturnEur,
      endValueEur: totalValueEur,
    };
  }

  const lastDate = allPoints[allPoints.length - 1]!.date;
  const startDate = (() => {
    const d = new Date(`${lastDate}T00:00:00.000Z`);
    if (timeframe === "1W") d.setUTCDate(d.getUTCDate() - 7);
    else if (timeframe === "1M") d.setUTCDate(d.getUTCDate() - 30);
    else if (timeframe === "1J") d.setUTCFullYear(d.getUTCFullYear() - 1);
    else if (timeframe === "YTD") return `${lastDate.slice(0, 4)}-01-01`;
    else return allPoints[0]!.date;
    return d.toISOString().slice(0, 10);
  })();

  const windowed = allPoints.filter((p) => p.date >= startDate);
  const sliced = windowed.length >= 2 ? windowed : allPoints.slice(-2);

  // Re-base TWR for the sliced window
  const baseTwrFactor = 1 + sliced[0]!.twrInclDivPct / 100;
  const rebasedPoints: PortfolioHistoryPoint[] = sliced.map((pt) => {
    const curFactor = 1 + pt.twrInclDivPct / 100;
    return {
      ...pt,
      twrInclDivPct:
        baseTwrFactor > 0
          ? ((curFactor / baseTwrFactor - 1) * 100)
          : pt.twrInclDivPct,
    };
  });

  const twrSummary = computeTimeframePerformance({
    points: rebasedPoints,
    timeframe,
    inclDividend: true,
    totalValueEur,
    totalReturnEur,
    totalReturnPercent: totalReturnPercent / 100,
    returnMethod: "TWR",
    cashBalanceEur,
  });

  let mwrrRatio = twrSummary.deltaRatio;
  if (timeframe === "ALL") {
    const lastPt = allPoints[allPoints.length - 1]!;
    const rawMwrr = (lastPt.mwrrInclDivPct ?? lastPt.twrInclDivPct) / 100;
    const baseVal = allPoints[0]!.valueEur || totalValueEur;
    mwrrRatio =
      cashBalanceEur > 0 && baseVal > 0
        ? rawMwrr * (baseVal / (baseVal + cashBalanceEur))
        : rawMwrr;
  } else {
    const firstPt = sliced[0]!;
    const lastPt = sliced[sliced.length - 1]!;
    const netFlowWindow = lastPt.investedEur - firstPt.investedEur;
    const avgCapital = firstPt.valueEur + cashBalanceEur + netFlowWindow * 0.5;
    mwrrRatio = avgCapital > 1e-6 ? twrSummary.deltaEur / avgCapital : 0;
  }

  return {
    deltaEur: twrSummary.deltaEur,
    twrRatio: twrSummary.deltaRatio,
    mwrrRatio,
    startDate: sliced[0]!.date,
    endDate: sliced[sliced.length - 1]!.date,
    startValueEur: sliced[0]!.valueEur,
    endValueEur: sliced[sliced.length - 1]!.valueEur,
  };
}

export function PerformanceComparisonCard({
  totalValueEur,
  totalReturnEur,
  totalReturnPercent,
  cashBalanceEur,
}: PerformanceComparisonCardProps) {
  const { locale, hideAmounts, activeTaxpayerId, activeAccountId } = useApp();
  const isNl = locale === "nl";

  const [tab, setTab] = useState<BreakdownTab>("total");
  const [allPoints, setAllPoints] = useState<PortfolioHistoryPoint[]>([]);
  const [breakdown, setBreakdown] = useState<AnalyticsBreakdownData | null>(null);
  const [taxSummary, setTaxSummary] = useState<TaxEngineResult | null>(null);
  const [instrumentNames, setInstrumentNames] = useState<Record<string, string>>({});
  const [transactions, setTransactions] = useState<
    Array<{
      id: string;
      date: string;
      isin: string;
      type: string;
      quantity: number;
      unitPriceEur: number;
      feeEur: number;
      tobEur: number;
    }>
  >([]);
  const [drawerKey, setDrawerKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const histParams = new URLSearchParams({ timeframe: "ALL" });
    if (activeTaxpayerId) histParams.set("taxpayerId", activeTaxpayerId);
    if (activeAccountId) histParams.set("accountId", activeAccountId);

    const anaParams = new URLSearchParams();
    if (activeTaxpayerId) anaParams.set("taxpayerId", activeTaxpayerId);
    if (activeAccountId) anaParams.set("accountId", activeAccountId);

    const txParams = new URLSearchParams();
    if (activeAccountId) txParams.set("accountId", activeAccountId);

    Promise.all([
      finappFetch(`/api/portfolio/history?${histParams.toString()}`, {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      finappFetch(`/api/analytics?${anaParams.toString()}`, {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      finappFetch("/api/tax-summary", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
      finappFetch(`/api/transactions?${txParams.toString()}`, {
        cache: "no-store",
      }).then((r) => (r.ok ? r.json() : null)),
      finappFetch("/api/instruments", { cache: "no-store" }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([histJson, anaJson, sumJson, txJson, instJson]) => {
        if (cancelled) return;
        if (Array.isArray(histJson?.points)) {
          setAllPoints(histJson.points);
        }
        const s = anaJson?.analytics?.summary;
        const f = anaJson?.analytics?.fees;
        if (s && f) {
          setBreakdown({
            unrealizedPnlEur: s.unrealizedPnlEur ?? 0,
            realizedPnlEur: s.realizedPnlEur ?? 0,
            netDividendsEur: s.netDividendsEur ?? 0,
            totalBrokerFeesEur: f.totalBrokerFeesEur ?? 0,
            totalTobEur: f.totalTobEur ?? 0,
            totalFxFeesEur: f.totalFxFeesEur ?? 0,
            totalAllFeesEur: f.totalAllFeesEur ?? 0,
          });
        }
        if (sumJson?.summary) {
          setTaxSummary(sumJson.summary);
        }
        if (Array.isArray(txJson?.transactions)) {
          setTransactions(txJson.transactions);
        }
        if (Array.isArray(instJson?.instruments)) {
          const map: Record<string, string> = {};
          for (const inst of instJson.instruments) {
            if (inst?.isin) map[inst.isin] = inst.name ?? inst.isin;
          }
          setInstrumentNames(map);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeTaxpayerId, activeAccountId]);

  const rows = useMemo(() => {
    const computed = PERIOD_ROWS.map((p) => {
      const res = computePeriodFromAllPoints(
        allPoints,
        p.id,
        totalValueEur,
        totalReturnEur,
        totalReturnPercent,
        cashBalanceEur
      );
      return {
        key: p.id as string,
        id: p.id,
        label: isNl ? p.labelNl : p.labelEn,
        ...res,
      };
    });

    // Add CAGR (Max) when history spans at least 90 days
    if (allPoints.length >= 2) {
      const firstMs = Date.parse(`${allPoints[0]!.date}T00:00:00.000Z`);
      const lastMs = Date.parse(
        `${allPoints[allPoints.length - 1]!.date}T00:00:00.000Z`
      );
      const years = (lastMs - firstMs) / (365.25 * 86_400_000);
      const maxRow = computed.find((r) => r.id === "ALL");
      if (years >= 0.25 && maxRow) {
        const twrCagr =
          1 + maxRow.twrRatio > 0
            ? Math.pow(1 + maxRow.twrRatio, 1 / years) - 1
            : 0;
        const mwrrCagr =
          1 + maxRow.mwrrRatio > 0
            ? Math.pow(1 + maxRow.mwrrRatio, 1 / years) - 1
            : 0;
        computed.push({
          key: "CAGR",
          id: "ALL",
          label: `CAGR (Max · ${years.toFixed(1)}j)`,
          deltaEur: maxRow.deltaEur / years,
          twrRatio: twrCagr,
          mwrrRatio: mwrrCagr,
          startDate: maxRow.startDate,
          endDate: maxRow.endDate,
          startValueEur: maxRow.startValueEur,
          endValueEur: maxRow.endValueEur,
        });
      }
    }

    return computed;
  }, [
    allPoints,
    totalValueEur,
    totalReturnEur,
    totalReturnPercent,
    cashBalanceEur,
    isNl,
  ]);

  if (allPoints.length === 0 && !breakdown) return null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {isNl ? "Prestatievergelijking" : "Performance comparison"}
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isNl
              ? "Vergelijk koerswinst, TWR en MWRR over alle periodes"
              : "Compare gain, TWR, and MWRR across timeframes"}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
          {(
            [
              { id: "total", label: isNl ? "Totaal" : "Total" },
              { id: "unrealized", label: isNl ? "Ongerealiseerd" : "Unrealized" },
              { id: "realized", label: isNl ? "Gerealiseerd" : "Realized" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                tab === t.id
                  ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === "total" ? (
        <div className="grid gap-5 lg:grid-cols-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 lg:col-span-2">
            {(() => {
              const maxAbsRatio = Math.max(
                0.01,
                ...rows.map((r) => Math.abs(r.twrRatio))
              );
              const shortTag: Record<string, string> = {
                "1W": "1W",
                "1M": "1M",
                YTD: "YTD",
                "1J": "1J",
                ALL: "MAX",
              };
              return rows.map((r, idx) => {
                const isCagr = r.label.startsWith("CAGR");
                const tag = isCagr ? "CAGR" : (shortTag[r.id] ?? r.id);
                const isPos = r.deltaEur >= 0;
                const barPct = Math.min(
                  100,
                  Math.max(6, (Math.abs(r.twrRatio) / maxAbsRatio) * 100)
                );
                return (
                  <button
                    key={`${r.key}-${idx}`}
                    type="button"
                    onClick={() => setDrawerKey(r.key)}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-left transition hover:border-blue-400/60 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:hover:border-blue-500/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[10px] font-bold tracking-wider text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {tag}
                      </span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                          r.twrRatio >= 0
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {r.twrRatio >= 0 ? "+" : "-"}
                        {formatPercent(Math.abs(r.twrRatio), 2)}
                      </span>
                    </div>

                    <div className="mt-3">
                      <div
                        className={`font-mono text-base font-bold ${
                          isPos ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {hideAmounts
                          ? "€ ••••"
                          : `${formatEur(r.deltaEur, { signed: true })}${isCagr ? "/j" : ""}`}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>MWRR</span>
                        <span
                          className={`font-mono font-medium ${
                            r.mwrrRatio >= 0
                              ? "text-emerald-400/90"
                              : "text-rose-400/90"
                          }`}
                        >
                          {r.mwrrRatio >= 0 ? "+" : "-"}
                          {formatPercent(Math.abs(r.mwrrRatio), 2)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className={`h-full rounded-full ${
                          r.twrRatio >= 0 ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                );
              });
            })()}
          </div>

          {breakdown && (
            <button
              type="button"
              onClick={() => setDrawerKey("TOTAL_MAX")}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs transition hover:border-blue-400/60 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)] dark:hover:border-blue-500/50"
            >
              <div>
                <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {isNl ? "Totaal opbouw (Max)" : "All-time breakdown"}
                </div>
                <div className="space-y-2.5 font-mono">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-sans text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      {isNl ? "Ongerealiseerde winst" : "Unrealized gain"}
                    </span>
                    <span
                      className={
                        breakdown.unrealizedPnlEur >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {hideAmounts
                        ? "€ ••••"
                        : formatEur(breakdown.unrealizedPnlEur, { signed: true })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-sans text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-blue-400" />
                      {isNl ? "Gerealiseerde winst" : "Realized gain"}
                    </span>
                    <span
                      className={
                        breakdown.realizedPnlEur >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {hideAmounts
                        ? "€ ••••"
                        : formatEur(breakdown.realizedPnlEur, { signed: true })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-sans text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      {isNl ? "Ontvangen dividend" : "Dividends"}
                    </span>
                    <span className="text-emerald-400">
                      {hideAmounts
                        ? "€ ••••"
                        : formatEur(breakdown.netDividendsEur, { signed: true })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-sans text-slate-400">
                      <span className="h-2 w-2 rounded-full bg-rose-400" />
                      {isNl ? "Gemaakte kosten & TOB" : "Fees & TOB"}
                    </span>
                    <span className="text-rose-400">
                      {hideAmounts
                        ? "€ ••••"
                        : formatEur(-breakdown.totalAllFeesEur, { signed: true })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono font-semibold dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                <span className="font-sans text-slate-200">
                  {isNl ? "Netto resultaat" : "Net total"}
                </span>
                <span
                  className={
                    breakdown.unrealizedPnlEur +
                      breakdown.realizedPnlEur +
                      breakdown.netDividendsEur -
                      breakdown.totalAllFeesEur >=
                    0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }
                >
                  {hideAmounts
                    ? "€ ••••"
                    : formatEur(
                        breakdown.unrealizedPnlEur +
                          breakdown.realizedPnlEur +
                          breakdown.netDividendsEur -
                          breakdown.totalAllFeesEur,
                        { signed: true }
                      )}
                </span>
              </div>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
          {breakdown ? (
            <div className="grid gap-4 sm:grid-cols-3 font-mono">
              <div>
                <div className="font-sans text-[11px] text-slate-400">
                  {tab === "unrealized"
                    ? isNl
                      ? "Ongerealiseerde koerswinst"
                      : "Unrealized price gain"
                    : isNl
                      ? "Gerealiseerde winst"
                      : "Realized gain"}
                </div>
                <div
                  className={`mt-1 text-base font-bold ${
                    (tab === "unrealized"
                      ? breakdown.unrealizedPnlEur
                      : breakdown.realizedPnlEur) >= 0
                      ? "text-emerald-400"
                      : "text-rose-400"
                  }`}
                >
                  {hideAmounts
                    ? "€ ••••"
                    : formatEur(
                        tab === "unrealized"
                          ? breakdown.unrealizedPnlEur
                          : breakdown.realizedPnlEur,
                        { signed: true }
                      )}
                </div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-slate-400">
                  {isNl ? "Broker- & FX-kosten" : "Broker & FX fees"}
                </div>
                <div className="mt-1 text-base font-semibold text-rose-400">
                  {hideAmounts
                    ? "€ ••••"
                    : formatEur(
                        -(breakdown.totalBrokerFeesEur + breakdown.totalFxFeesEur),
                        { signed: true }
                      )}
                </div>
              </div>
              <div>
                <div className="font-sans text-[11px] text-slate-400">
                  {isNl ? "Beurstaks (TOB)" : "Transaction tax (TOB)"}
                </div>
                <div className="mt-1 text-base font-semibold text-rose-400">
                  {hideAmounts
                    ? "€ ••••"
                    : formatEur(-breakdown.totalTobEur, { signed: true })}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-slate-500">—</div>
          )}
        </div>
      )}

      {drawerKey && (() => {
        const selectedRow = rows.find((r) => r.key === drawerKey) ?? null;
        const isTotalAll = drawerKey === "TOTAL_MAX" || drawerKey === "ALL";
        const scopedSales = (taxSummary?.realizedSales ?? []).filter(
          (s) => !activeAccountId || s.accountId === activeAccountId
        );
        const scopedOpenHoldings = (taxSummary?.openHoldings ?? []).filter(
          (h) => !activeAccountId || h.accountId === activeAccountId
        );
        const windowTxs =
          !isTotalAll && selectedRow?.startDate && selectedRow?.endDate
            ? transactions.filter(
                (t) =>
                  t.date >= selectedRow.startDate! &&
                  t.date <= selectedRow.endDate!
              )
            : transactions;

        return (
          <div
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setDrawerKey(null)}
          >
            <div
              className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-[var(--app-border)]">
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {isTotalAll
                      ? isNl
                        ? "Berekening Netto Resultaat (Max)"
                        : "Net Total Return Breakdown (Max)"
                      : `${selectedRow?.label ?? drawerKey} — ${isNl ? "Berekening" : "Calculation"}`}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {isTotalAll
                      ? isNl
                        ? "Alle open posities, gerealiseerde verkopen en gemaakte kosten"
                        : "All open positions, realized sales, and transaction fees"
                      : `${selectedRow?.startDate ?? "—"} → ${selectedRow?.endDate ?? "—"}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerKey(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-5 space-y-5 text-xs">
                {selectedRow && !isTotalAll && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Startwaarde" : "Start value"} ({selectedRow.startDate})
                      </span>
                      <span>
                        {hideAmounts ? "€ ••••" : formatEur(selectedRow.startValueEur)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Eindwaarde" : "End value"} ({selectedRow.endDate})
                      </span>
                      <span>
                        {hideAmounts ? "€ ••••" : formatEur(selectedRow.endValueEur)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-800 pt-2 font-semibold">
                      <span className="font-sans text-slate-200">
                        {isNl ? "Periodewinst" : "Period gain"}
                      </span>
                      <span
                        className={
                          selectedRow.deltaEur >= 0 ? "text-emerald-400" : "text-rose-400"
                        }
                      >
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(selectedRow.deltaEur, { signed: true })}
                      </span>
                    </div>
                    <div className="flex justify-between text-[11px]">
                      <span className="font-sans text-slate-400">TWR / MWRR</span>
                      <span>
                        {selectedRow.twrRatio >= 0 ? "+" : "-"}
                        {formatPercent(Math.abs(selectedRow.twrRatio), 2)} /{" "}
                        {selectedRow.mwrrRatio >= 0 ? "+" : "-"}
                        {formatPercent(Math.abs(selectedRow.mwrrRatio), 2)}
                      </span>
                    </div>
                  </div>
                )}

                {breakdown && isTotalAll && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Ongerealiseerde winst (open)" : "Unrealized gain (open)"}
                      </span>
                      <span className="text-emerald-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(breakdown.unrealizedPnlEur, { signed: true })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Gerealiseerde winst (verkopen)" : "Realized gain (sales)"}
                      </span>
                      <span className="text-emerald-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(breakdown.realizedPnlEur, { signed: true })}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-400">
                        {isNl ? "Kosten & TOB" : "Fees & TOB"}
                      </span>
                      <span className="text-rose-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(-breakdown.totalAllFeesEur, { signed: true })}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-slate-800 pt-2 font-semibold">
                      <span className="font-sans text-slate-100">
                        {isNl ? "Netto resultaat" : "Net total"}
                      </span>
                      <span className="text-emerald-400">
                        {hideAmounts
                          ? "€ ••••"
                          : formatEur(
                              breakdown.unrealizedPnlEur +
                                breakdown.realizedPnlEur +
                                breakdown.netDividendsEur -
                                breakdown.totalAllFeesEur,
                              { signed: true }
                            )}
                      </span>
                    </div>
                  </div>
                )}

                {isTotalAll && scopedSales.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {isNl
                        ? `Bijdragende verkopen (${scopedSales.length})`
                        : `Contributing realized sales (${scopedSales.length})`}
                    </h4>
                    <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                      {[...scopedSales]
                        .sort((a, b) => b.date.localeCompare(a.date))
                        .map((s) => (
                          <div
                            key={s.transactionId}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-[var(--app-border)]"
                          >
                            <div>
                              <div className="font-medium text-slate-200">
                                {instrumentNames[s.isin] ?? s.isin}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {s.date} · {s.quantity} @{" "}
                                {hideAmounts ? "€ ••••" : formatEur(s.saleUnitPriceEur)}
                              </div>
                            </div>
                            <div
                              className={`font-mono font-semibold ${
                                s.realizedGainEur >= 0
                                  ? "text-emerald-400"
                                  : "text-rose-400"
                              }`}
                            >
                              {hideAmounts
                                ? "€ ••••"
                                : formatEur(s.realizedGainEur, { signed: true })}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {isTotalAll && scopedOpenHoldings.length > 0 && (
                  <div>
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {isNl
                        ? `Open posities (${scopedOpenHoldings.length})`
                        : `Open holdings (${scopedOpenHoldings.length})`}
                    </h4>
                    <div className="space-y-1.5">
                      {scopedOpenHoldings.map((h) => {
                        const costEur = getHoldingPortfolioCostBasisEur(h);
                        const gain =
                          h.currentPriceEur != null
                            ? h.totalQuantity * h.currentPriceEur - costEur
                            : null;
                        return (
                          <div
                            key={`${h.accountId}-${h.isin}`}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-[var(--app-border)]"
                          >
                            <div>
                              <div className="font-medium text-slate-200">
                                {instrumentNames[h.isin] ?? h.isin}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {h.totalQuantity} st ·{" "}
                                {isNl ? "Basis " : "Cost "}
                                {hideAmounts ? "€ ••••" : formatEur(costEur)}
                              </div>
                            </div>
                            <div
                              className={`font-mono font-semibold ${
                                (gain ?? 0) >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {gain != null
                                ? hideAmounts
                                  ? "€ ••••"
                                  : formatEur(gain, { signed: true })
                                : "—"}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {!isTotalAll && (
                  <div>
                    <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {isNl
                        ? `Transacties in periode (${windowTxs.length})`
                        : `Transactions in period (${windowTxs.length})`}
                    </h4>
                    {windowTxs.length === 0 ? (
                      <p className="rounded-lg border border-slate-200 p-3 text-slate-400 dark:border-[var(--app-border)]">
                        {isNl
                          ? "Geen aan- of verkopen in deze periode — het rendement komt volledig uit koersbeweging van je open posities."
                          : "No buys or sells in this period — return comes purely from price movement of open holdings."}
                      </p>
                    ) : (
                      <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                        {windowTxs.map((t) => (
                          <div
                            key={t.id}
                            className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-[var(--app-border)]"
                          >
                            <div>
                              <div className="font-medium text-slate-200">
                                {instrumentNames[t.isin] ?? t.isin}
                              </div>
                              <div className="font-mono text-[11px] text-slate-400">
                                {t.date} · {t.type} · {t.quantity}
                              </div>
                            </div>
                            <div className="font-mono text-slate-200">
                              {hideAmounts
                                ? "€ ••••"
                                : formatEur(t.quantity * t.unitPriceEur)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
