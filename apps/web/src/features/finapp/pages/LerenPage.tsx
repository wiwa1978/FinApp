"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useMemo, useState } from "react";
import { BookOpen, Calculator, Search } from "lucide-react";
import { useApp } from "@/features/finapp/components/AppProvider";
import type { TobCalculatorResponse } from "@product/contracts";
import { formatEur } from "@product/contracts";

const GLOSSARY: Array<{ term: string; termEn?: string; nl: string; en: string }> = [
  {
    term: "Meerwaardebelasting (2026)",
    termEn: "Capital Gains Tax (2026)",
    nl: "10% belasting op gerealiseerde meerwaarden boven €10.000 vrijstelling per persoon per jaar.",
    en: "10% Belgian capital gains tax on realized gains above the €10,000/person annual exemption.",
  },
  {
    term: "Fotomoment (31/12/2025)",
    termEn: "Snapshot Date (31/12/2025)",
    nl: "Standaard referentiewaarde voor effecten aangekocht vóór 2026.",
    en: "Default reference valuation on 31/12/2025 for holdings acquired before 2026.",
  },
  {
    term: "Historische aankoopprijs (2026–2030)",
    termEn: "Historical Purchase Cost (2026–2030)",
    nl: "Tijdelijke uitzondering: als je historische aankoopprijs hoger ligt dan 31/12/2025, vermindert dit de belastbare winst (zonder aftrekbaar verlies te creëren).",
    en: "Temporary 2026–2030 rule: higher historical cost reduces taxable gain without creating a deductible loss.",
  },
  {
    term: "FIFO",
    nl: "First-In, First-Out: oudste stukken (eerst Pre-2026 blok, dan 2026+ lots) worden eerst verkocht per effect per rekening.",
    en: "First-In, First-Out lot matching per instrument per account.",
  },
  {
    term: "Overdraagbare vrijstelling",
    termEn: "Carry-Forward Exemption",
    nl: "Onbenut deel van de eerste €1.000 vrijstelling per jaar, op te sparen tot max. €5.000 over 5 jaar (totaal €15.000).",
    en: "Unused portion of the first €1,000 annual exemption, carried forward up to €5,000 over 5 years.",
  },
  {
    term: "TOB (Beurstaks)",
    termEn: "TOB (Stock Exchange Tax)",
    nl: "Taks op beursverrichtingen: 0,12% (max €1.300), 0,35% (max €1.600) of 1,32% (max €4.000).",
    en: "Belgian stock exchange tax: 0.12% (cap €1,300), 0.35% (cap €1,600), or 1.32% (cap €4,000).",
  },
  {
    term: "Roerende Voorheffing (RV)",
    termEn: "Belgian Withholding Tax (RV)",
    nl: "30% Belgische belasting op dividenden en interesten.",
    en: "30% Belgian withholding tax on dividends and interest.",
  },
  {
    term: "Dividendvrijstelling (€833)",
    termEn: "Dividend Exemption (€833)",
    nl: "Vrijstelling op eerste €833/persoon aan dividenden uit individuele aandelen (max. €249,90 via code 1437/2437; ETF's uitgesloten).",
    en: "Exemption on first €833/person of individual stock dividends (max €249.90 via code 1437/2437; ETFs excluded).",
  },
  {
    term: "Reynderstaks",
    termEn: "Reynders Tax",
    nl: "30% belasting op de obligatiecomponent (TIS) bij verkoop van fondsen/ETF's met meer dan 10% vastrentende waarden.",
    en: "30% tax on the bond component upon selling funds/ETFs holding >10% fixed income.",
  },
  {
    term: "TER (Total Expense Ratio)",
    nl: "Jaarlijkse lopende fondskosten van een ETF, verrekend in de koers.",
    en: "Annual ongoing fund fee of an ETF, embedded in its NAV.",
  },
  {
    term: "TWR (Time-Weighted Return)",
    nl: "Tijdgewogen rendement dat stortingen en opnames neutraliseert om eerlijk met een benchmark te vergelijken.",
    en: "Time-weighted return neutralizing cashflows for fair benchmark comparison.",
  },
  {
    term: "Opt-In / Opt-Out",
    nl: "Keuze bij Belgische banken: 10% broninhouding op meerwaarden (Opt-In) of zelf aangeven via Tax-on-Web (Opt-Out).",
    en: "Choice at Belgian banks: 10% automatic CGT withholding (Opt-In) or self-report on Tax-on-Web (Opt-Out).",
  },
];

export default function LerenPage() {
  const { locale } = useApp();
  const isNl = locale === "nl";

  const [tab, setTab] = useState<"calc" | "glossary">("calc");
  const [glossaryQuery, setGlossaryQuery] = useState("");

  // Standalone Calculator 1: CGT
  const [cgtSalePrice, setCgtSalePrice] = useState("25000");
  const [cgtSnap2025, setCgtSnap2025] = useState("10000");
  const [cgtHistCost, setCgtHistCost] = useState("12000");
  const [cgtLosses, setCgtLosses] = useState("0");
  const [cgtCarryForward, setCgtCarryForward] = useState("0");

  const cgtBasis = Math.max(Number(cgtSnap2025) || 0, Number(cgtHistCost) || 0);
  const cgtRawGain = Math.max(0, (Number(cgtSalePrice) || 0) - cgtBasis);
  const cgtNetGain = Math.max(0, cgtRawGain - (Number(cgtLosses) || 0));
  const cgtExemption = 10000 + Math.min(5000, Math.max(0, Number(cgtCarryForward) || 0));
  const cgtTaxDue = Math.max(0, (cgtNetGain - cgtExemption) * 0.1);

  // Standalone Calculator 2: TOB
  const [tobAmount, setTobAmount] = useState("5000");
  const [tobRate, setTobRate] = useState<"0.0012" | "0.0035" | "0.0132">("0.0012");
  const [tobTradesPerYear, setTobTradesPerYear] = useState("12");
  const [tobSingle, setTobSingle] = useState(6);
  const [tobAnnual, setTobAnnual] = useState(72);

  useEffect(() => {
    const controller = new AbortController();
    const tobCapEur = tobRate === "0.0012" ? 1300 : tobRate === "0.0035" ? 1600 : 4000;
    const amountEur = Math.max(0, Number(tobAmount) || 0);
    const tradesPerYear = Math.max(1, Math.floor(Number(tobTradesPerYear) || 1));

    finappFetch("/api/calculators/tob", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amountEur,
        tobRate: Number(tobRate),
        tobCapEur,
        tradesPerYear,
      }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as TobCalculatorResponse;
        setTobSingle(data.singleTradeTobEur);
        setTobAnnual(data.annualTobEur);
      })
      .catch(() => {
        // Ignore aborted requests
      });

    return () => controller.abort();
  }, [tobAmount, tobRate, tobTradesPerYear]);

  // Standalone Calculator 3: Dividend
  const [divGross, setDivGross] = useState("1000");
  const [divForeignPct, setDivForeignPct] = useState("15");
  const [divIsEtf, setDivIsEtf] = useState(false);
  const [divPersons, setDivPersons] = useState<1 | 2>(1);
  const divForeignAmt = (Number(divGross) || 0) * ((Number(divForeignPct) || 0) / 100);
  const divAfterForeign = Math.max(0, (Number(divGross) || 0) - divForeignAmt);
  const divBeRv = divAfterForeign * 0.3;
  const divNet = divAfterForeign - divBeRv;
  const divReclaim = divIsEtf
    ? 0
    : Math.min(divBeRv, 833 * divPersons * 0.3);

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter(
      (g) =>
        g.term.toLowerCase().includes(q) ||
        (g.termEn && g.termEn.toLowerCase().includes(q)) ||
        g.nl.toLowerCase().includes(q) ||
        g.en.toLowerCase().includes(q)
    );
  }, [glossaryQuery]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          <BookOpen className="h-6 w-6 text-blue-600 dark:text-[var(--app-accent-text)]" />
          <span>{isNl ? "Leren & Rekenhulpen" : "Learn & Calculators"}</span>
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isNl
            ? "Losse Belgische belastingcalculators (meerwaarde, beurstaks, dividend) en begrippenlijst"
            : "Standalone Belgian tax calculators (CGT, TOB, dividend) and investing glossary"}
        </p>
      </div>

      <div className="flex gap-1 border-b border-slate-200 pb-2 dark:border-[var(--app-border)]">
        <button
          type="button"
          onClick={() => setTab("calc")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === "calc"
              ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <Calculator className="h-3.5 w-3.5" />
          <span>{isNl ? "3 Rekenhulpen" : "3 Calculators"}</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("glossary")}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
            tab === "glossary"
              ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]"
              : "text-slate-600 dark:text-slate-400"
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>{isNl ? "Begrippenlijst" : "Glossary"}</span>
        </button>
      </div>

      {tab === "calc" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* 1. Meerwaardebelasting Calculator */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              1. {isNl ? "Meerwaardebelasting" : "Capital Gains Tax"}
            </h2>
            <div className="mt-3 space-y-2.5 text-xs">
              <div>
                <label className="text-slate-500">{isNl ? "Verkoopbedrag (€)" : "Sale proceeds (€)"}</label>
                <input
                  type="number"
                  value={cgtSalePrice}
                  onChange={(e) => setCgtSalePrice(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-500">31/12/2025 (€)</label>
                  <input
                    type="number"
                    value={cgtSnap2025}
                    onChange={(e) => setCgtSnap2025(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
                <div>
                  <label className="text-slate-500">{isNl ? "Hist. aankoop (€)" : "Hist. cost (€)"}</label>
                  <input
                    type="number"
                    value={cgtHistCost}
                    onChange={(e) => setCgtHistCost(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-500">{isNl ? "Minwaarden (€)" : "Losses (€)"}</label>
                  <input
                    type="number"
                    value={cgtLosses}
                    onChange={(e) => setCgtLosses(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
                <div>
                  <label className="text-slate-500">{isNl ? "Overgedragen (€)" : "Carry-fwd (€)"}</label>
                  <input
                    type="number"
                    max="5000"
                    value={cgtCarryForward}
                    onChange={(e) => setCgtCarryForward(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-[var(--app-surface)]">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isNl ? "Netto meerwaarde" : "Net gain"}</span>
                  <span className="font-mono font-semibold">{formatEur(cgtNetGain)}</span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-500">{isNl ? "Vrijstelling" : "Exemption"}</span>
                  <span className="font-mono">{formatEur(cgtExemption)}</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-bold dark:border-[var(--app-border)]">
                  <span>{isNl ? "Belasting (10%)" : "Tax due (10%)"}</span>
                  <span className="font-mono text-blue-600 dark:text-[var(--app-accent-text)]">
                    {formatEur(cgtTaxDue)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 2. TOB Calculator */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              2. {isNl ? "Beurstaks (TOB)" : "Stock Exchange Tax (TOB)"}
            </h2>
            <div className="mt-3 space-y-2.5 text-xs">
              <div>
                <label className="text-slate-500">{isNl ? "Orderbedrag (€)" : "Order amount (€)"}</label>
                <input
                  type="number"
                  value={tobAmount}
                  onChange={(e) => setTobAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                />
              </div>
              <div>
                <label className="text-slate-500">{isNl ? "Tarief" : "Rate"}</label>
                <select
                  value={tobRate}
                  onChange={(e) =>
                    setTobRate(e.target.value as "0.0012" | "0.0035" | "0.0132")
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                >
                  <option value="0.0012">0,12% (EER ETF / Obligatie · max €1.300)</option>
                  <option value="0.0035">0,35% (Aandelen · max €1.600)</option>
                  <option value="0.0132">1,32% (Kap. ETF in BE · max €4.000)</option>
                </select>
              </div>
              <div>
                <label className="text-slate-500">{isNl ? "Transacties per jaar" : "Trades per year"}</label>
                <input
                  type="number"
                  min="1"
                  value={tobTradesPerYear}
                  onChange={(e) => setTobTradesPerYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                />
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-[var(--app-surface)]">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isNl ? "Per transactie" : "Per trade"}</span>
                  <span className="font-mono font-semibold">{formatEur(tobSingle)}</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-bold dark:border-[var(--app-border)]">
                  <span>{isNl ? "Per jaar" : "Per year"}</span>
                  <span className="font-mono text-blue-600 dark:text-[var(--app-accent-text)]">
                    {formatEur(tobAnnual)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Dividendbelasting Calculator */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              3. {isNl ? "Dividendbelasting" : "Dividend Tax"}
            </h2>
            <div className="mt-3 space-y-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-500">{isNl ? "Bruto (€)" : "Gross (€)"}</label>
                  <input
                    type="number"
                    value={divGross}
                    onChange={(e) => setDivGross(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
                <div>
                  <label className="text-slate-500">{isNl ? "Bronbelasting (%)" : "Foreign tax (%)"}</label>
                  <input
                    type="number"
                    value={divForeignPct}
                    onChange={(e) => setDivForeignPct(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
                  />
                </div>
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={divIsEtf}
                    onChange={(e) => setDivIsEtf(e.target.checked)}
                  />
                  <span>ETF / Fonds</span>
                </label>
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 dark:border-[var(--app-border)]">
                  {([1, 2] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDivPersons(p)}
                      className={`rounded px-2 py-0.5 ${
                        divPersons === p
                          ? "bg-blue-600 text-white"
                          : "text-slate-500"
                      }`}
                    >
                      {p} {isNl ? "pers." : "pers."}
                    </button>
                  ))}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 dark:bg-[var(--app-surface)]">
                <div className="flex justify-between">
                  <span className="text-slate-500">{isNl ? "Buitenl. bronbelasting" : "Foreign tax"}</span>
                  <span className="font-mono text-rose-500">-{formatEur(divForeignAmt)}</span>
                </div>
                <div className="mt-1 flex justify-between">
                  <span className="text-slate-500">BE RV (30%)</span>
                  <span className="font-mono text-rose-500">-{formatEur(divBeRv)}</span>
                </div>
                <div className="mt-1 flex justify-between font-semibold">
                  <span>{isNl ? "Netto ontvangen" : "Net received"}</span>
                  <span className="font-mono">{formatEur(divNet)}</span>
                </div>
                <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 font-bold text-emerald-600 dark:border-[var(--app-border)] dark:text-emerald-400">
                  <span>{isNl ? "Recupereerbaar (1437)" : "Reclaimable (1437)"}</span>
                  <span className="font-mono">{formatEur(divReclaim)}</span>
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={glossaryQuery}
              onChange={(e) => setGlossaryQuery(e.target.value)}
              placeholder={isNl ? "Zoek term..." : "Search term..."}
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-xs dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {filteredGlossary.map((g) => (
              <div
                key={g.term}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {isNl ? g.term : (g.termEn ?? g.term)}
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {isNl ? g.nl : g.en}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
