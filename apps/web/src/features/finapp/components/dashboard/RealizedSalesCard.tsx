"use client";

import { FileDown, ReceiptText } from "lucide-react";
import { formatDate, formatEur } from "@product/contracts";
import type { DashboardRealizedSaleRow } from "@/features/finapp/lib/serviceTypes";
import { BrokerBadge } from "./BrokerBadge";

interface RealizedSalesCardProps {
  taxpayerId: string | null;
  selectedYear: number;
  availableYears: number[];
  onYearChange: (year: number) => void;
  sales: DashboardRealizedSaleRow[];
  netRealizedGainEur: number;
  heading: string;
  emptyText: string;
  pdfButtonLabel: string;
}

function formatQty(qty: number): string {
  return Number.isInteger(qty) ? String(qty) : qty.toFixed(4).replace(/\.?0+$/, "");
}

export function RealizedSalesCard({
  taxpayerId,
  selectedYear,
  availableYears,
  onYearChange,
  sales,
  netRealizedGainEur,
  heading,
  emptyText,
  pdfButtonLabel,
}: RealizedSalesCardProps) {
  const pdfHref = taxpayerId
    ? `/api/tax-return/pdf?taxpayerId=${encodeURIComponent(taxpayerId)}&year=${selectedYear}`
    : `/api/tax-return/pdf?year=${selectedYear}`;

  const hasSnapshotOrException = sales.some(
    (s) => s.usesSnapshotPrice || s.usesHistoricalCostException
  );

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/75">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <ReceiptText className="h-4 w-4 text-slate-400" />
          <div>
            <h2 className="text-base font-semibold text-slate-100">{heading}</h2>
            <p className="text-xs text-slate-400">
              Net realized gain ({selectedYear}):{" "}
              <span
                className={
                  netRealizedGainEur > 0
                    ? "font-medium text-emerald-400"
                    : netRealizedGainEur < 0
                      ? "font-medium text-rose-400"
                      : "font-medium text-slate-300"
                }
              >
                {formatEur(netRealizedGainEur, { signed: true })}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="dashboard-tax-year" className="sr-only">
            Tax Year
          </label>
          <select
            id="dashboard-tax-year"
            value={selectedYear}
            onChange={(e) => onYearChange(Number(e.target.value))}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr} className="bg-slate-900 text-slate-100">
                {yr}
              </option>
            ))}
          </select>

          <a
            href={pdfHref}
            download
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 hover:text-white"
          >
            <FileDown className="h-3.5 w-3.5 text-emerald-400" />
            <span>{pdfButtonLabel}</span>
          </a>
        </div>
      </div>

      {sales.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <p className="text-sm text-slate-400">{emptyText}</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="border-b border-slate-800/80 bg-slate-950/40 text-xs uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-5 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Instrument</th>
                <th className="px-4 py-3 font-medium">Account</th>
                <th className="px-4 py-3 text-right font-medium">Qty</th>
                <th className="px-4 py-3 text-right font-medium">
                  Acquisition Basis
                </th>
                <th className="px-4 py-3 text-right font-medium">Sale Price</th>
                <th className="px-4 py-3 text-right font-medium">
                  Realized Gain / Loss
                </th>
                <th className="px-5 py-3 text-right font-medium">
                  Bank Tax Withheld
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {sales.map((sale) => (
                <tr
                  key={sale.transactionId}
                  className="transition-colors hover:bg-slate-800/30"
                >
                  <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-300">
                    {formatDate(sale.date)}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-slate-100">
                      {sale.instrumentName}
                    </div>
                    <div className="font-mono text-[11px] text-slate-400">
                      {sale.ticker ? `${sale.ticker} · ` : ""}
                      {sale.isin}
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <BrokerBadge broker={sale.broker} />
                      <span className="text-xs text-slate-300">
                        {sale.accountName}
                      </span>
                      {sale.ownershipShare < 0.9999 && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                          {Math.round(sale.ownershipShare * 100)}% share
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-slate-200">
                    {formatQty(sale.attributedQuantity)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <div className="font-mono text-xs text-slate-200">
                      {formatEur(sale.avgBasisUnitPriceEur)}
                      {sale.usesSnapshotPrice && (
                        <span
                          className="ml-0.5 text-amber-400"
                          title="2025-12-31 Snapshot Price"
                        >
                          *
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex justify-end">
                      {sale.usesHistoricalCostException ? (
                        <span className="rounded border border-violet-500/30 bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                          Historical Cost Exception
                        </span>
                      ) : sale.usesSnapshotPrice ? (
                        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                          Snapshot Price
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">
                          {sale.costBasisLabel}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs text-slate-200">
                    {formatEur(sale.saleUnitPriceEur)}
                  </td>
                  <td
                    className={`whitespace-nowrap px-4 py-3.5 text-right font-mono text-xs font-semibold ${
                      sale.attributedRealizedGainEur > 0
                        ? "text-emerald-400"
                        : sale.attributedRealizedGainEur < 0
                          ? "text-rose-400"
                          : "text-slate-300"
                    }`}
                  >
                    {formatEur(sale.attributedRealizedGainEur, { signed: true })}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right">
                    <div className="font-mono text-xs text-slate-200">
                      {formatEur(sale.attributedTaxWithheldEur)}
                    </div>
                    {sale.withholdingEstimated &&
                      sale.attributedTaxWithheldEur > 0 && (
                        <div className="text-[10px] text-slate-500">
                          Est. ({sale.taxRegime})
                        </div>
                      )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {hasSnapshotOrException && (
            <div className="border-t border-slate-800/70 px-5 py-2.5 text-[11px] text-slate-400">
              <span className="text-amber-400">*</span> Pre-2026 Block units use
              the 2025-12-31 Snapshot Price unless the 2026–2030 Historical Cost
              Exception lowers the taxable gain.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
