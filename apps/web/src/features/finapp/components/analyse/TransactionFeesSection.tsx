"use client";

import React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { formatDate } from "@product/contracts";
import type { AnalyticsResult, FeePerInstrumentRow } from "@product/core";
import { BrokerIcon, InstrumentAvatar } from "./AnalyseWidgets";

function fmtPct(pct: number, decimals = 2): string {
  const norm = Object.is(pct, -0) ? 0 : pct;
  const fixed = Math.abs(norm).toFixed(decimals).replace(".", ",");
  if (norm < 0) return `-${fixed}%`;
  return `${fixed}%`;
}

export function TransactionFeesSection({
  fees,
  feeFilter,
  setFeeFilter,
  filteredFeeRows,
  expandedFeeKeys,
  toggleFeeRow,
  isNl,
  cardClass,
  fmtEur,
}: {
  fees: AnalyticsResult["fees"];
  feeFilter: "active" | "sold" | "all";
  setFeeFilter: (filter: "active" | "sold" | "all") => void;
  filteredFeeRows: FeePerInstrumentRow[];
  expandedFeeKeys: Record<string, boolean>;
  toggleFeeRow: (key: string) => void;
  isNl: boolean;
  cardClass: string;
  fmtEur: (n: number, opts?: { signed?: boolean; decimals?: number }) => string;
}) {
  return (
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
  );
}
