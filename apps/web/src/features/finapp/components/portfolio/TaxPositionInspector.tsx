"use client";

import { finappApiUrl } from "@/features/finapp/lib/api";

import React from "react";
import { Calculator, FileDown } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { TaxEngineResult } from "@product/core";
import { formatDate, formatEur } from "@product/contracts";
import type { InstrumentRecord } from "@/features/finapp/lib/serviceTypes";

interface TaxPositionInspectorProps {
  summary: TaxEngineResult | null;
  instruments: InstrumentRecord[];
}

export function TaxPositionInspector({
  summary,
  instruments,
}: TaxPositionInspectorProps) {
  const { messages, accounts, activeTaxpayerId, activeTaxpayer } = useApp();

  if (!summary) {
    return null;
  }

  const accountNameById = new Map(accounts.map((a) => [a.id, a.name]));
  const instrumentNameByIsin = new Map(
    instruments.map((i) => [i.isin, i.name])
  );

  const tpSummary = activeTaxpayerId
    ? summary.taxpayerSummaries[activeTaxpayerId]
    : undefined;
  const yearSummaries = tpSummary
    ? Object.values(tpSummary.years).sort((a, b) => a.taxYear - b.taxYear)
    : [];

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/70 p-5 space-y-6">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
        <Calculator className="h-4 w-4 text-emerald-400" />
        <span>
          {messages.portfolio.taxInspectorSection}
          {activeTaxpayer ? ` — ${activeTaxpayer.name}` : ""}
        </span>
      </div>

      {/* Per-Year Tax Summary */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {messages.portfolio.annualSummaryHeading}
        </h3>
        {yearSummaries.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            No tax years computed yet.
          </p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Year</th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Net Realized Gain
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Annual Exemption
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Remaining Exemption
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Tax Due (10%)
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Bank Withheld
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Net Payable / Refund
                  </th>
                  <th className="py-2 pr-3 text-right font-medium">
                    Next-Yr Carry-Forward
                  </th>
                  <th className="py-2 text-right font-medium">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-200">
                {yearSummaries.map((yr) => (
                  <tr key={yr.taxYear}>
                    <td className="py-2 pr-3 font-mono font-medium">
                      {yr.taxYear}
                    </td>
                    <td
                      className={`py-2 pr-3 text-right font-mono ${
                        yr.netRealizedGainEur > 0
                          ? "text-emerald-400"
                          : yr.netRealizedGainEur < 0
                            ? "text-rose-400"
                            : "text-slate-300"
                      }`}
                    >
                      {formatEur(yr.netRealizedGainEur, { signed: true })}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {formatEur(yr.totalExemptionEur)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-emerald-300">
                      {formatEur(yr.remainingExemptionEur)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {formatEur(yr.taxDueEur)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-slate-400">
                      {formatEur(yr.taxWithheldEur)}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono font-medium">
                      {formatEur(yr.netTaxPayableEur, { signed: true })}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono text-slate-300">
                      {formatEur(yr.carryForwardEndEur)}
                    </td>
                    <td className="py-2 text-right">
                      <a
                        href={finappApiUrl(`/api/tax-return/pdf?taxpayerId=${encodeURIComponent(yr.taxpayerId)}&year=${yr.taxYear}`)}
                        download
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                        title={`Download ${yr.taxYear} Tax Return PDF`}
                      >
                        <FileDown className="h-3 w-3" />
                        <span>PDF</span>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Open Pre-2026 Blocks & 2026+ FIFO Lots */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {messages.portfolio.pre2026BlocksHeading}
        </h3>
        {summary.openHoldings.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            {messages.portfolio.noOpenPositions}
          </p>
        ) : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {summary.openHoldings.map((holding) => (
              <div
                key={`${holding.accountId}::${holding.isin}`}
                className="rounded-lg border border-slate-800 bg-slate-950/70 p-3.5 text-xs space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-medium text-slate-100">
                      {instrumentNameByIsin.get(holding.isin) ?? holding.isin}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {accountNameById.get(holding.accountId) ??
                        holding.accountId}{" "}
                      · <span className="font-mono">{holding.isin}</span>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-slate-200">
                      Qty: {holding.totalQuantity}
                    </div>
                    {holding.unrealizedGainEur !== null && (
                      <div
                        className={
                          holding.unrealizedGainEur >= 0
                            ? "text-emerald-400"
                            : "text-rose-400"
                        }
                      >
                        {formatEur(holding.unrealizedGainEur, { signed: true })}
                      </div>
                    )}
                  </div>
                </div>

                {holding.pre2026Block && (
                  <div className="rounded border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-[11px] text-amber-200">
                    <span className="font-semibold">Pre-2026 Block:</span>{" "}
                    {holding.pre2026Block.quantity} units · Avg Orig{" "}
                    {formatEur(holding.pre2026Block.weightedAvgOrigPriceEur)} ·
                    Snapshot{" "}
                    {holding.pre2026Block.snapshotPrice2025Eur !== null
                      ? formatEur(holding.pre2026Block.snapshotPrice2025Eur)
                      : "Missing (using orig)"}
                  </div>
                )}

                {holding.lots.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-slate-400">
                      2026+ FIFO Lots ({holding.lots.length}):
                    </div>
                    {holding.lots.map((lot) => (
                      <div
                        key={lot.id}
                        className="flex justify-between rounded bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-300"
                      >
                        <span>{formatDate(lot.acquisitionDate)}</span>
                        <span>
                          {lot.quantity} @ {formatEur(lot.unitPriceEur)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
