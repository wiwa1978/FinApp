"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Briefcase,
  Calculator,
  FileSpreadsheet,
  Settings,
} from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { AssetDetailDrawer } from "@/features/finapp/components/dashboard/AssetDetailDrawer";
import { ImportPanel } from "@/features/finapp/components/import/ImportPanel";
import { InstrumentsMarketDataPanel } from "@/features/finapp/components/market-data/InstrumentsMarketDataPanel";
import { BackupRestorePanel } from "@/features/finapp/components/portfolio/BackupRestorePanel";
import { InstrumentsSection } from "@/features/finapp/components/portfolio/InstrumentsSection";
import { TaxPositionInspector } from "@/features/finapp/components/portfolio/TaxPositionInspector";
import { TransactionsSection } from "@/features/finapp/components/portfolio/TransactionsSection";
import { SaleSimulatorModal } from "@/features/finapp/components/simulator/SaleSimulatorModal";
import type { TaxEngineResult } from "@product/core";
import { formatEur, formatPercent } from "@product/contracts";
import type {
  InstrumentRecord,
  TransactionRecord,
} from "@/features/finapp/lib/serviceTypes";

type HoldingsTab = "active" | "sold" | "history" | "manage";
type ActiveSortColumn =
  | "name"
  | "quantity"
  | "price"
  | "avgCost"
  | "value"
  | "pnl"
  | "pnlPct"
  | "weight";

export default function PortfolioPage() {
  const {
    messages,
    accounts,
    taxpayers,
    activeAccountId,
    activeTaxpayerId,
    hideAmounts,
    locale,
  } = useApp();
  const isNl = locale === "nl";

  const [activeTab, setActiveTab] = useState<HoldingsTab>("active");
  const [instruments, setInstruments] = useState<InstrumentRecord[]>([]);
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [taxSummary, setTaxSummary] = useState<TaxEngineResult | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [marketDataRefreshKey, setMarketDataRefreshKey] = useState(0);
  const [drawerIsin, setDrawerIsin] = useState<string | null>(null);
  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [sortColumn, setSortColumn] = useState<ActiveSortColumn>("value");
  const [sortAsc, setSortAsc] = useState(false);

  const handleSort = (col: ActiveSortColumn) => {
    if (sortColumn === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortColumn(col);
      setSortAsc(col === "name");
    }
  };

  const loadPortfolioData = useCallback(async () => {
    try {
      setLoadError(null);
      const [instRes, txRes, sumRes] = await Promise.all([
        finappFetch("/api/instruments", { cache: "no-store" }),
        finappFetch("/api/transactions", { cache: "no-store" }),
        finappFetch("/api/tax-summary", { cache: "no-store" }),
      ]);

      if (!instRes.ok || !txRes.ok || !sumRes.ok) {
        throw new Error("Failed to load portfolio data");
      }

      const instData = (await instRes.json()) as {
        instruments: InstrumentRecord[];
      };
      const txData = (await txRes.json()) as {
        transactions: TransactionRecord[];
      };
      const sumData = (await sumRes.json()) as { summary: TaxEngineResult };

      setInstruments(instData.instruments);
      setTransactions(txData.transactions);
      setTaxSummary(sumData.summary);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : "Failed to load portfolio data"
      );
    }
  }, []);

  useEffect(() => {
    void loadPortfolioData();
  }, [loadPortfolioData]);

  const taxpayerNameById = new Map(taxpayers.map((t) => [t.id, t.name]));
  const instByIsin = useMemo(
    () => new Map(instruments.map((i) => [i.isin, i])),
    [instruments]
  );

  const openPositions = useMemo(() => {
    const raw = taxSummary?.openHoldings ?? [];
    const filtered = activeAccountId
      ? raw.filter((h) => h.accountId === activeAccountId)
      : raw;
    const totalVal = filtered.reduce((sum, h) => {
      const inst = instByIsin.get(h.isin);
      return sum + (inst?.currentPriceEur ?? 0) * h.totalQuantity;
    }, 0);
    return filtered.map((h) => {
      const inst = instByIsin.get(h.isin);
      const price = inst?.currentPriceEur ?? null;
      const valueEur = price != null ? price * h.totalQuantity : null;
      const costEur = h.fifoCostBasisEur ?? 0;
      const avgUnitCostEur = h.totalQuantity > 0 ? costEur / h.totalQuantity : 0;
      const pnlEur = valueEur != null ? valueEur - costEur : null;
      const pnlPct =
        pnlEur != null && costEur > 1e-6 ? (pnlEur / costEur) * 100 : null;
      const weightPct =
        totalVal > 0 && valueEur != null ? (valueEur / totalVal) * 100 : 0;
      return {
        ...h,
        name: inst?.name ?? h.isin,
        ticker: inst?.ticker ?? null,
        price,
        valueEur,
        costEur,
        avgUnitCostEur,
        pnlEur,
        pnlPct,
        weightPct,
      };
    });
  }, [taxSummary, activeAccountId, instByIsin]);

  const soldPositions = useMemo(() => {
    const sales = taxSummary?.realizedSales ?? [];
    const scoped = sales.filter(
      (s) => !activeAccountId || s.accountId === activeAccountId
    );
    return scoped
      .map((s) => {
        const inst = instByIsin.get(s.isin);
        const proceedsEur = s.quantity * s.saleUnitPriceEur;
        const costEur = proceedsEur - s.realizedGainEur;
        const avgBuyPriceEur = s.quantity > 0 ? costEur / s.quantity : 0;
        const pnlPct =
          costEur > 1e-6 ? (s.realizedGainEur / costEur) * 100 : null;
        const currentPriceEur = inst?.currentPriceEur ?? null;
        const postClosePct =
          currentPriceEur != null && s.saleUnitPriceEur > 1e-6
            ? ((currentPriceEur - s.saleUnitPriceEur) / s.saleUnitPriceEur) * 100
            : null;
        return {
          id: s.transactionId,
          isin: s.isin,
          name: inst?.name ?? s.isin,
          ticker: inst?.ticker ?? null,
          date: s.date,
          qtySold: s.quantity,
          avgBuyPriceEur,
          saleUnitPriceEur: s.saleUnitPriceEur,
          currentPriceEur,
          postClosePct,
          proceedsEur,
          realizedGainEur: s.realizedGainEur,
          pnlPct,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [taxSummary, activeAccountId, instByIsin]);

  const filteredTransactions = useMemo(
    () =>
      activeAccountId
        ? transactions.filter((t) => t.accountId === activeAccountId)
        : transactions,
    [transactions, activeAccountId]
  );

  const tabs: Array<{ id: HoldingsTab; label: string; count?: number }> = [
    { id: "active", label: isNl ? "Actief" : "Active", count: openPositions.length },
    { id: "sold", label: isNl ? "Verkocht" : "Sold", count: soldPositions.length },
    {
      id: "history",
      label: isNl ? "Geschiedenis" : "History",
      count: filteredTransactions.length,
    },
    { id: "manage", label: isNl ? "Import & Beheer" : "Import & Manage" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50">
            {isNl ? "Beleggingen" : "Holdings"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSimulatorOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
          >
            <Calculator className="h-3.5 w-3.5" />
            <span>{isNl ? "Verkopen / Simuleren" : "Sell / Simulate"}</span>
          </button>
          <Link
            href="/extensions/import"
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:bg-white dark:text-[#111211] dark:hover:bg-neutral-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>{isNl ? "Importeren" : "Import"}</span>
          </Link>
          <Link
            href="/extensions/settings#rekeningen"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
          >
            <Settings className="h-3.5 w-3.5" />
            <span>{messages.portfolio.manageAccountsAction}</span>
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-600 dark:text-rose-300">
          {loadError}
        </div>
      )}

      {/* Kapitas Sub-tabs */}
      <div className="flex flex-wrap gap-1 border-b border-slate-200 pb-2 dark:border-[var(--app-border)]">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
            }`}
          >
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] text-slate-600 dark:bg-[var(--app-surface-elevated)] dark:text-slate-400">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab 1: Actief */}
      {activeTab === "active" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          {openPositions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {messages.portfolio.noOpenPositions}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                    {(
                      [
                        { id: "name", label: isNl ? "Effect" : "Instrument", align: "left" },
                        { id: "quantity", label: isNl ? "Aantal" : "Qty", align: "right" },
                        { id: "price", label: isNl ? "Koers" : "Price", align: "right" },
                        { id: "avgCost", label: isNl ? "Aankoopprijs" : "Avg buy price", align: "right" },
                        { id: "value", label: isNl ? "Waarde" : "Value", align: "right" },
                        { id: "pnl", label: isNl ? "Winst/verlies" : "P&L", align: "right" },
                        { id: "pnlPct", label: isNl ? "Winst/verlies %" : "P&L %", align: "right" },
                        { id: "weight", label: isNl ? "Gewicht" : "Weight", align: "right" },
                      ] as Array<{ id: ActiveSortColumn; label: string; align: "left" | "right" }>
                    ).map((col, idx) => {
                      const isActive = sortColumn === col.id;
                      const SortIcon = isActive
                        ? sortAsc
                          ? ArrowUp
                          : ArrowDown
                        : ArrowUpDown;
                      const padClass =
                        idx === 0
                          ? "py-2 pr-3"
                          : idx === 7
                            ? "py-2 pl-3"
                            : "px-3 py-2";
                      return (
                        <th
                          key={col.id}
                          className={`${padClass} ${col.align === "right" ? "text-right" : "text-left"}`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSort(col.id)}
                            className={`inline-flex items-center gap-1 uppercase tracking-wider transition hover:text-slate-200 ${
                              isActive ? "text-slate-200" : ""
                            }`}
                          >
                            <span>{col.label}</span>
                            <SortIcon className="h-3 w-3 opacity-70" />
                          </button>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                  {[...openPositions]
                    .sort((a, b) => {
                      const dir = sortAsc ? 1 : -1;
                      switch (sortColumn) {
                        case "name":
                          return a.name.localeCompare(b.name) * dir;
                        case "quantity":
                          return (a.totalQuantity - b.totalQuantity) * dir;
                        case "price":
                          return ((a.price ?? -Infinity) - (b.price ?? -Infinity)) * dir;
                        case "avgCost":
                          return (a.avgUnitCostEur - b.avgUnitCostEur) * dir;
                        case "value":
                          return ((a.valueEur ?? -Infinity) - (b.valueEur ?? -Infinity)) * dir;
                        case "pnl":
                          return ((a.pnlEur ?? -Infinity) - (b.pnlEur ?? -Infinity)) * dir;
                        case "pnlPct":
                          return ((a.pnlPct ?? -Infinity) - (b.pnlPct ?? -Infinity)) * dir;
                        case "weight":
                          return (a.weightPct - b.weightPct) * dir;
                      }
                    })
                    .map((h) => (
                    <tr
                      key={`${h.accountId}-${h.isin}`}
                      onClick={() => setDrawerIsin(h.isin)}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {h.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {h.ticker ?? h.isin}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {h.totalQuantity.toFixed(2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {h.price != null
                          ? hideAmounts
                            ? "€ ••••"
                            : formatEur(h.price)
                          : "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                        {hideAmounts ? "€ ••••" : formatEur(h.avgUnitCostEur)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {h.valueEur != null
                          ? hideAmounts
                            ? "€ ••••"
                            : formatEur(h.valueEur)
                          : "—"}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-medium ${
                          (h.pnlEur ?? 0) >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {h.pnlEur != null
                          ? hideAmounts
                            ? "€ ••••"
                            : `${h.pnlEur >= 0 ? "+" : ""}${formatEur(h.pnlEur)}`
                          : "—"}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-medium ${
                          (h.pnlPct ?? 0) >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {h.pnlPct != null
                          ? `${h.pnlPct >= 0 ? "+" : ""}${h.pnlPct.toFixed(2)}%`
                          : "—"}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono text-slate-500">
                        {h.weightPct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
                {(() => {
                  const totalCostEur = openPositions.reduce(
                    (sum, h) => sum + h.costEur,
                    0
                  );
                  const totalValueEur = openPositions.reduce(
                    (sum, h) => sum + (h.valueEur ?? 0),
                    0
                  );
                  const totalPnlEur = openPositions.reduce(
                    (sum, h) => sum + (h.pnlEur ?? 0),
                    0
                  );
                  const totalPnlPct =
                    totalCostEur > 0 ? (totalPnlEur / totalCostEur) * 100 : null;
                  const scopedCashBalanceEur = accounts
                    .filter((acc) => {
                      if (activeAccountId) return acc.id === activeAccountId;
                      if (!activeTaxpayerId) return true;
                      return acc.ownerships.some(
                        (o) => o.taxpayerId === activeTaxpayerId
                      );
                    })
                    .reduce((sum, acc) => sum + (acc.cashBalanceEur ?? 0), 0);
                  return (
                    <tbody className="border-t-2 border-slate-200 bg-slate-50/70 font-semibold dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                      <tr>
                        <td className="py-3 pr-3 text-left text-slate-900 dark:text-slate-100">
                          {isNl ? "Totaal" : "Total"}{" "}
                          <span className="font-normal text-slate-500">
                            ({openPositions.length})
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-500">—</td>
                        <td className="px-3 py-3 text-right font-mono text-slate-500">—</td>
                        <td className="px-3 py-3 text-right font-mono text-slate-500">
                          {hideAmounts ? "€ ••••" : formatEur(totalCostEur)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-slate-900 dark:text-slate-100">
                          {hideAmounts ? "€ ••••" : formatEur(totalValueEur)}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono ${
                            totalPnlEur >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {hideAmounts
                            ? "€ ••••"
                            : `${totalPnlEur >= 0 ? "+" : ""}${formatEur(totalPnlEur)}`}
                        </td>
                        <td
                          className={`px-3 py-3 text-right font-mono ${
                            (totalPnlPct ?? 0) >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {totalPnlPct != null
                            ? `${totalPnlPct >= 0 ? "+" : ""}${totalPnlPct.toFixed(2)}%`
                            : "—"}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono text-slate-500">
                          100.0%
                        </td>
                      </tr>
                      {Math.abs(scopedCashBalanceEur) > 0.005 && (
                        <>
                          <tr className="border-t border-slate-200 dark:border-[var(--app-border)]">
                            <td className="py-2.5 pr-3 text-left text-slate-500 dark:text-slate-400">
                              Cash
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-200">
                              {hideAmounts ? "€ ••••" : formatEur(scopedCashBalanceEur)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="py-2.5 pl-3 text-right font-mono text-slate-500">—</td>
                          </tr>
                          <tr className="border-t border-slate-200 dark:border-[var(--app-border)]">
                            <td className="py-2.5 pr-3 text-left text-emerald-400">
                              {isNl ? "Totaal vermogen" : "Total wealth"}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-emerald-400">
                              {hideAmounts
                                ? "€ ••••"
                                : formatEur(totalValueEur + scopedCashBalanceEur)}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="px-3 py-2.5 text-right font-mono text-slate-500">—</td>
                            <td className="py-2.5 pl-3 text-right font-mono text-slate-500">—</td>
                          </tr>
                        </>
                      )}
                    </tbody>
                  );
                })()}
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Verkocht */}
      {activeTab === "sold" && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {isNl ? "Verkochte beleggingen" : "Sold investments"}
            </h2>
            <p className="text-[11px] text-slate-500">
              {isNl ? "Afgeronde posities" : "Closed positions"}
            </p>
          </div>
          {soldPositions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              {messages.dashboard.realizedSalesEmpty}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                    <th className="py-2 pr-3">{isNl ? "Naam" : "Name"}</th>
                    <th className="px-3 py-2">{isNl ? "Verkoopdatum" : "Sale date"}</th>
                    <th className="px-3 py-2 text-right">{isNl ? "Aantal" : "Qty"}</th>
                    <th className="px-3 py-2 text-right">{isNl ? "Aankoopkoers" : "Buy price"}</th>
                    <th className="px-3 py-2 text-right">{isNl ? "Verkoopkoers" : "Sale price"}</th>
                    <th className="px-3 py-2 text-right">{isNl ? "Winst/Verlies" : "P&L"}</th>
                    <th className="py-2 pl-3 text-right">{isNl ? "Na verkoop (α)" : "Post-close (α)"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/70">
                  {soldPositions.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setDrawerIsin(row.isin)}
                      className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-[var(--app-surface-elevated)]"
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {row.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {row.ticker ?? row.isin}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-500">
                        {row.date}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {row.qtySold}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-slate-500">
                        {hideAmounts ? "€ ••••" : formatEur(row.avgBuyPriceEur)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {hideAmounts ? "€ ••••" : formatEur(row.saleUnitPriceEur)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-semibold ${
                          row.realizedGainEur >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        <div>
                          {hideAmounts
                            ? "€ ••••"
                            : `${row.realizedGainEur >= 0 ? "+" : ""}${formatEur(
                                row.realizedGainEur
                              )}`}
                        </div>
                        {row.pnlPct != null && (
                          <div className="text-[10px] opacity-80">
                            {row.pnlPct >= 0 ? "+" : ""}
                            {row.pnlPct.toFixed(2)}%
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono">
                        {row.postClosePct != null ? (
                          <div>
                            <div
                              className={
                                row.postClosePct <= 0
                                  ? "font-semibold text-emerald-400"
                                  : "font-semibold text-amber-400"
                              }
                              title={
                                isNl
                                  ? "Koersverandering sinds verkoop (negatief = goed verkocht)"
                                  : "Price change since sale (negative = good exit)"
                              }
                            >
                              {row.postClosePct >= 0 ? "+" : ""}
                              {row.postClosePct.toFixed(2)}%
                            </div>
                            {row.currentPriceEur != null && (
                              <div className="text-[10px] text-slate-500">
                                {isNl ? "Nu " : "Now "}
                                {hideAmounts ? "€ ••••" : formatEur(row.currentPriceEur)}
                              </div>
                            )}
                          </div>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 3: Geschiedenis */}
      {activeTab === "history" && (
        <TransactionsSection
          instruments={instruments}
          transactions={filteredTransactions}
          onChanged={loadPortfolioData}
        />
      )}

      {/* Tab 4: Import & Beheer */}
      {activeTab === "manage" && (
        <div className="space-y-6">
          <TaxPositionInspector
            summary={taxSummary}
            instruments={instruments}
          />
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Briefcase className="h-4 w-4 text-emerald-500" />
              <span>{messages.portfolio.accountsSection}</span>
            </div>
            {accounts.length === 0 ? (
              <p className="mt-4 text-sm text-slate-500">
                {messages.portfolio.noAccountsYet}
              </p>
            ) : (
              <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {accounts.map((account) => (
                  <div
                    key={account.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {account.name}
                      </span>
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-[var(--app-surface-elevated)] dark:text-slate-300">
                        {messages.settings.brokers[account.broker]}
                      </span>
                    </div>
                    <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      {messages.settings.regimes[account.defaultTaxRegime]} ·{" "}
                      {account.withholdsTob
                        ? isNl
                          ? "TOB ingehouden"
                          : "TOB withheld"
                        : isNl
                          ? "TOB zelf aangeven"
                          : "Self-declare TOB"}
                    </div>
                    <div className="mt-1.5 text-xs text-slate-500">
                      {account.ownerships
                        .map(
                          (o) =>
                            `${taxpayerNameById.get(o.taxpayerId) ?? "Taxpayer"} (${formatPercent(
                              o.ownershipShare * 100,
                              0
                            )})`
                        )
                        .join(", ")}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <ImportPanel
            onImported={() => {
              void loadPortfolioData();
              setMarketDataRefreshKey((k) => k + 1);
            }}
          />

          <InstrumentsMarketDataPanel
            refreshTrigger={marketDataRefreshKey}
            onMarketDataUpdated={loadPortfolioData}
          />

          <InstrumentsSection
            instruments={instruments}
            onChanged={loadPortfolioData}
          />

          <BackupRestorePanel onRestored={loadPortfolioData} />
        </div>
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
