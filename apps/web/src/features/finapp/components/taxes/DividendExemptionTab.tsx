"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur } from "@product/contracts";
import type { DividendSummaryResult } from "@product/core";

export function DividendExemptionTab() {
  const { activeTaxpayerId, selectedTaxYear, hideAmounts, locale } = useApp();
  const isNl = locale === "nl";
  const [summary, setSummary] = useState<DividendSummaryResult | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ year: String(selectedTaxYear) });
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    finappFetch(`/api/dividends/summary?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { summary?: DividendSummaryResult } | null) => {
        setSummary(json?.summary ?? null);
      });
  }, [activeTaxpayerId, selectedTaxYear]);

  const fmt = (n: number) => (hideAmounts ? "€ ••••" : formatEur(n));

  if (!summary) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
        ...
      </div>
    );
  }

  const pct =
    summary.exemption.capEur > 0
      ? Math.min(
          100,
          Math.round(
            (summary.exemption.exemptUsedEur / summary.exemption.capEur) * 100
          )
        )
      : 0;

  const eligiblePayouts = summary.payouts.filter(
    (p) => p.assetType === "STOCK" && p.isExemptEligible
  );

  return (
    <div className="space-y-4">
      {/* Two KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {isNl
              ? `Terug te krijgen via je aangifte (${selectedTaxYear})`
              : `Reclaimable via tax return (${selectedTaxYear})`}
          </div>
          <div
            className={`mt-3 text-3xl font-semibold tracking-tight ${
              summary.exemption.reclaimableRvEur > 0
                ? "text-emerald-600 dark:text-emerald-400"
                : "text-slate-900 dark:text-slate-50"
            }`}
          >
            {fmt(summary.exemption.reclaimableRvEur)}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {isNl
              ? "30% roerende voorheffing op je vrijgestelde dividenden"
              : "30% withholding tax on your exempt dividends"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="text-sm font-medium text-slate-500 dark:text-slate-400">
            {isNl ? "Resterende vrijstelling" : "Remaining exemption"}
          </div>
          <div className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {fmt(summary.exemption.exemptRemainingEur)}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {isNl
              ? `Vrijstelling ${selectedTaxYear}: ${formatEur(summary.exemption.capEur)} aan dividenden per persoon`
              : `Exemption ${selectedTaxYear}: ${formatEur(summary.exemption.capEur)} in dividends per person`}
          </p>
          {pct > 0 && (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-[var(--app-surface-elevated)]">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Stock Dividends List / Empty State */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {isNl
              ? `Dividenden van aandelen in ${selectedTaxYear}`
              : `Stock dividends in ${selectedTaxYear}`}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {isNl
              ? "Na buitenlandse bronheffing: het bedrag waarop België 30% inhoudt"
              : "After foreign withholding tax: the amount on which Belgium withholds 30%"}
          </p>
        </div>

        {eligiblePayouts.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {isNl
              ? `Geen dividenden van aandelen in ${selectedTaxYear}`
              : `No stock dividends in ${selectedTaxYear}`}
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                  <th className="py-2">{isNl ? "Datum" : "Date"}</th>
                  <th className="py-2">{isNl ? "Aandeel" : "Stock"}</th>
                  <th className="py-2">{isNl ? "Rekening" : "Account"}</th>
                  <th className="py-2 text-right">
                    {isNl ? "Na buitenl. bronheffing" : "After foreign tax"}
                  </th>
                  <th className="py-2 text-right">
                    {isNl ? "BE RV (30%)" : "BE RV (30%)"}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {eligiblePayouts.map((p) => {
                  const afterForeign =
                    p.attributedGrossEur - p.attributedForeignWithholdingEur;
                  return (
                    <tr key={p.id}>
                      <td className="py-2.5 font-mono text-slate-500 dark:text-slate-400">
                        {p.payDate}
                      </td>
                      <td className="py-2.5">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {p.instrumentName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">
                          {p.isin}
                        </div>
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-300">
                        {p.accountName}
                      </td>
                      <td className="py-2.5 text-right font-mono text-slate-900 dark:text-slate-100">
                        {fmt(afterForeign)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                        {fmt(p.attributedBelgianRvEur)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {(summary.exemption.excludedEtfGrossEur > 0 ||
          summary.exemption.foreignUnwithheldRvDueEur > 0) && (
          <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-[var(--app-border)] dark:text-slate-400">
            {summary.exemption.excludedEtfGrossEur > 0 && (
              <span>
                {isNl
                  ? "Uitgesloten ETF's/fondsen:"
                  : "Excluded ETFs/funds:"}{" "}
                <strong className="font-mono text-slate-700 dark:text-slate-200">
                  {fmt(summary.exemption.excludedEtfGrossEur)}
                </strong>
              </span>
            )}
            {summary.exemption.foreignUnwithheldRvDueEur > 0 && (
              <span>
                {isNl
                  ? "Nog aan te geven (buitenl. broker boven vrijstelling):"
                  : "Self-declare due (foreign broker above exemption):"}{" "}
                <strong className="font-mono text-amber-600 dark:text-amber-400">
                  {fmt(summary.exemption.foreignUnwithheldRvDueEur)}
                </strong>
              </span>
            )}
          </div>
        )}
      </section>

      {/* Info Box */}
      <div className="flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/70 p-4 text-xs leading-relaxed text-blue-900 dark:border-[var(--app-accent)]/30 dark:bg-[var(--app-accent-soft)] dark:text-blue-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500 dark:text-[var(--app-accent-text)]" />
        <p>
          {isNl ? (
            <>
              <strong className="font-semibold">Zo vraag je het terug.</strong>{" "}
              Hield je bank 30% in (Belgische bank)? Vul dan in je aangifte in
              vak VII, code 1437 (je partner: 2437) de roerende voorheffing in
              op je dividenden uit aandelen, tot €249,90 per persoon. Bij een
              buitenlandse broker werd er geen Belgische voorheffing ingehouden:
              dan geef je je dividenden zelf aan en pas je daar de vrijstelling
              toe. Uitkeringen van ETF&apos;s en fondsen tellen niet mee voor
              deze vrijstelling.
            </>
          ) : (
            <>
              <strong className="font-semibold">How to reclaim.</strong> Did
              your Belgian bank withhold 30%? Enter the withholding tax on
              individual stock dividends in Box VII, code 1437 (partner: 2437),
              up to €249.90 per person. At a foreign broker without Belgian
              withholding, declare your dividends yourself and apply the
              exemption there. Distributions from ETFs and funds do not count
              toward this exemption.
            </>
          )}
        </p>
      </div>
    </div>
  );
}
