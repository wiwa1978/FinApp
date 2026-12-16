"use client";

import React from "react";
import { Check } from "lucide-react";
import { formatDate } from "@product/contracts";
import type { AnalyticsResult } from "@product/core";
import { CompanyAvatar } from "./AnalyseWidgets";

function fmtPct(pct: number, decimals = 2): string {
  const norm = Object.is(pct, -0) ? 0 : pct;
  const fixed = Math.abs(norm).toFixed(decimals).replace(".", ",");
  if (norm < 0) return `-${fixed}%`;
  return `${fixed}%`;
}

export function EtfXraySection({
  etfXray,
  isNl,
  cardClass,
  fmtEur,
}: {
  etfXray: AnalyticsResult["etfXray"];
  isNl: boolean;
  cardClass: string;
  fmtEur: (n: number, opts?: { signed?: boolean; decimals?: number }) => string;
}) {
  return (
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
  );
}
