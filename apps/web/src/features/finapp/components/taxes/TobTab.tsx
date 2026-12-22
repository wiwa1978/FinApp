"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { Calculator } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import { formatEur } from "@product/contracts";
import {
  calculateSingleTradeTob,
  type TobSummaryResult,
} from "@product/core";

export function TobTab() {
  const { activeTaxpayerId, selectedTaxYear, hideAmounts, locale } = useApp();
  const isNl = locale === "nl";
  const [tob, setTob] = useState<TobSummaryResult | null>(null);
  const [loading, setLoading] = useState(true);

  // Quick TOB calculator state
  const [calcAmount, setCalcAmount] = useState("2500");
  const [calcRate, setCalcRate] = useState<"0.0012" | "0.0035" | "0.0132">("0.0012");

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ year: String(selectedTaxYear) });
    if (activeTaxpayerId) params.set("taxpayerId", activeTaxpayerId);
    finappFetch(`/api/taxes/overview?${params.toString()}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { tobSummary?: TobSummaryResult } | null) => {
        setTob(json?.tobSummary ?? null);
      })
      .finally(() => setLoading(false));
  }, [activeTaxpayerId, selectedTaxYear]);

  const fmt = (n: number) => (hideAmounts ? "€ ••••" : formatEur(n));

  const calcCap =
    calcRate === "0.0012" ? 1300 : calcRate === "0.0035" ? 1600 : 4000;
  const calcTob = calculateSingleTradeTob(
    Number(calcAmount) || 0,
    Number(calcRate),
    calcCap
  );

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)] dark:text-slate-400">
        ...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Empty / Withholding-Only Callout (matches original Kapitas design) */}
      {(!tob || !tob.hasSelfDeclareAccounts) && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
            {isNl ? "Beurstaks zelf aangeven" : "Self-declare Stock Exchange Tax (TOB)"}
          </h2>
          <p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {isNl
              ? 'Belegt een van je portefeuilles via een buitenlandse broker die de beurstaks niet voor je inhoudt? Dan moet je ze zelf aangeven. Kijk op je afrekening: staat er geen "TOB" op, dan doe je het zelf. (DEGIRO houdt ze voor wie in België woont wel in.) Kies bij die portefeuille als soort rekening "Buitenlandse broker" (Instellingen → Belastingen), dan zie je hier per maand wat je moet aangeven en tegen wanneer. Bij een Belgische bank houdt de bank de beurstaks zelf in.'
              : 'Do you invest through a foreign broker that does not withhold Belgian stock exchange tax (TOB)? Then you must declare it yourself. Check your trade confirmations: if "TOB" is not listed, you file it yourself. (DEGIRO withholds TOB for Belgian residents.) Set the account type to "Foreign broker" without TOB withholding in Settings, and your bi-monthly declarations and deadlines will appear here.'}
          </p>
          <div className="mt-5">
            <Link
              href="/extensions/settings#rekeningen"
              className="inline-flex items-center rounded-lg bg-[#4169e1] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              {isNl ? "Soort rekening instellen" : "Configure account type"}
            </Link>
          </div>
        </section>
      )}

      {tob && tob.hasSelfDeclareAccounts && (
        <>
          {/* KPIs */}
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isNl ? `Totaal TOB (${selectedTaxYear})` : `Total TOB (${selectedTaxYear})`}
              </div>
              <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-slate-50">
                {fmt(tob.totalTobPaidAllAccountsEur)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isNl ? "Ingehouden door broker" : "Withheld by broker"}
              </div>
              <div className="mt-2 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
                {fmt(tob.totalWithheldByBrokersEur)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {isNl ? "Zelf aan te geven" : "Self-declare due"}
              </div>
              <div className="mt-2 text-2xl font-semibold text-amber-600 dark:text-amber-400">
                {fmt(tob.totalSelfDeclareDueEur)}
              </div>
            </div>
          </section>

          {/* Bi-monthly self-declarations */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {isNl
                ? "Tweemaandelijkse TOB-aangiften (buitenlandse brokers zonder inhouding)"
                : "Bi-monthly TOB declarations (non-withholding foreign brokers)"}
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                    <th className="py-2">{isNl ? "Periode" : "Period"}</th>
                    <th className="py-2">{isNl ? "Uiterste datum" : "Deadline"}</th>
                    <th className="py-2 text-right">{isNl ? "Transacties" : "Trades"}</th>
                    <th className="py-2 text-right">{isNl ? "Basis" : "Base"}</th>
                    <th className="py-2 text-right">{isNl ? "Te betalen TOB" : "TOB due"}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {tob.biMonthlyDeclarations.map((p) => (
                    <tr key={p.periodIndex}>
                      <td className="py-2 font-medium">{p.label}</td>
                      <td className="py-2 font-mono text-slate-500">
                        {p.deadlineDate}
                      </td>
                      <td className="py-2 text-right font-mono">{p.tradeCount}</td>
                      <td className="py-2 text-right font-mono">
                        {fmt(p.taxableBaseEur)}
                      </td>
                      <td className="py-2 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                        {fmt(p.tobDueEur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Brackets summary when there are trades */}
      {tob && tob.totalTobPaidAllAccountsEur > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            {isNl ? "Overzicht per TOB-tarief" : "Summary by TOB bracket"}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {isNl
              ? "Belgische brokers (zoals Saxo BE & Bolero) en DEGIRO (voor Belgische inwoners) houden TOB standaard in."
              : "Belgian brokers (Saxo BE, Bolero) and DEGIRO (for Belgian residents) withhold TOB by default."}
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-400 dark:border-[var(--app-border)]">
                  <th className="py-2">{isNl ? "Tarief" : "Rate"}</th>
                  <th className="py-2 text-right">{isNl ? "Plafond" : "Cap"}</th>
                  <th className="py-2 text-right">{isNl ? "Transacties" : "Trades"}</th>
                  <th className="py-2 text-right">{isNl ? "Belastbare basis" : "Taxable base"}</th>
                  <th className="py-2 text-right">TOB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {tob.allAccountsByBracket.map((b) => (
                  <tr key={b.bracket}>
                    <td className="py-2 font-mono font-semibold">{b.ratePct}%</td>
                    <td className="py-2 text-right font-mono text-slate-500">
                      {formatEur(b.capEur)}
                    </td>
                    <td className="py-2 text-right font-mono">{b.tradeCount}</td>
                    <td className="py-2 text-right font-mono">
                      {fmt(b.taxableBaseEur)}
                    </td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {fmt(b.tobDueEur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Inline Quick TOB Calculator */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-50">
          <Calculator className="h-4 w-4 text-blue-500" />
          <span>{isNl ? "Snelle TOB-calculator" : "Quick TOB Calculator"}</span>
        </h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div>
            <label className="block text-xs text-slate-500">
              {isNl ? "Transactiebedrag (€)" : "Trade amount (€)"}
            </label>
            <input
              type="number"
              min="0"
              step="10"
              value={calcAmount}
              onChange={(e) => setCalcAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-500">
              {isNl ? "Tarief" : "Rate"}
            </label>
            <select
              value={calcRate}
              onChange={(e) =>
                setCalcRate(e.target.value as "0.0012" | "0.0035" | "0.0132")
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            >
              <option value="0.0012">0,12% (ETF EER / Obligatie · max €1.300)</option>
              <option value="0.0035">0,35% (Aandeel / Niet-EER ETF · max €1.600)</option>
              <option value="0.0132">1,32% (Kapitalisatie-ETF BE · max €4.000)</option>
            </select>
          </div>
          <div className="flex flex-col justify-end rounded-xl bg-slate-50 px-4 py-2 dark:bg-[var(--app-surface-elevated)]">
            <div className="text-[11px] text-slate-400">
              {isNl ? "Berekende beurstaks" : "Calculated TOB"}
            </div>
            <div className="text-lg font-bold text-slate-900 dark:text-white">
              {formatEur(calcTob)}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
