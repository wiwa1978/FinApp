"use client";

import React, { useMemo, useState } from "react";
import { formatEur } from "@product/contracts";

export function CompoundFireCalculator({ isNl }: { isNl: boolean }) {
  const [initialEur, setInitialEur] = useState("25000");
  const [monthlyEur, setMonthlyEur] = useState("500");
  const [years, setYears] = useState("15");
  const [annualReturnPct, setAnnualReturnPct] = useState("7");
  const [terPct, setTerPct] = useState("0.20");
  const [tobPct, setTobPct] = useState("0.12");

  const result = useMemo(() => {
    const start = Math.max(0, Number(initialEur) || 0);
    const monthly = Math.max(0, Number(monthlyEur) || 0);
    const horizon = Math.min(50, Math.max(1, Math.round(Number(years) || 1)));
    const grossReturn = (Number(annualReturnPct) || 0) / 100;
    const ter = Math.max(0, Number(terPct) || 0) / 100;
    const tob = Math.max(0, Number(tobPct) || 0) / 100;

    const netAnnualRate = Math.max(-0.5, grossReturn - ter);
    const monthlyRate = Math.pow(1 + netAnnualRate, 1 / 12) - 1;

    let balance = start * (1 - tob);
    let contributed = start;
    let totalTobPaid = start * tob;

    for (let m = 0; m < horizon * 12; m += 1) {
      const netContrib = monthly * (1 - tob);
      totalTobPaid += monthly * tob;
      contributed += monthly;
      balance = (balance + netContrib) * (1 + monthlyRate);
    }

    const totalGain = Math.max(0, balance - contributed);
    const exitCgt = Math.max(0, totalGain - 10_000) * 0.1;
    const afterTaxWealth = balance - exitCgt;
    const monthlySwr4Pct = (afterTaxWealth * 0.04) / 12;

    return {
      contributed,
      grossEndValue: balance,
      totalTobPaid,
      totalGain,
      exitCgt,
      afterTaxWealth,
      monthlySwr4Pct,
    };
  }, [initialEur, monthlyEur, years, annualReturnPct, terPct, tobPct]);

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h3 className="text-sm font-semibold">
          {isNl
            ? "Samengestelde groei & FIRE (na Belgische taksen)"
            : "After-Tax Compounding & Belgian FIRE"}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Startkapitaal (€)" : "Starting capital (€)"}
            </label>
            <input
              type="number"
              min="0"
              step="1000"
              value={initialEur}
              onChange={(e) => setInitialEur(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Maandelijkse inleg (€)" : "Monthly contribution (€)"}
            </label>
            <input
              type="number"
              min="0"
              step="50"
              value={monthlyEur}
              onChange={(e) => setMonthlyEur(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Looptijd (jaar)" : "Horizon (years)"}
            </label>
            <input
              type="number"
              min="1"
              max="50"
              value={years}
              onChange={(e) => setYears(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Verwacht rendement (%)" : "Expected return (%)"}
            </label>
            <input
              type="number"
              step="0.5"
              value={annualReturnPct}
              onChange={(e) => setAnnualReturnPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "ETF-kostenratio TER (%)" : "ETF TER (%)"}
            </label>
            <input
              type="number"
              min="0"
              step="0.05"
              value={terPct}
              onChange={(e) => setTerPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "TOB op aankopen (%)" : "TOB on purchases (%)"}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={tobPct}
              onChange={(e) => setTobPct(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h3 className="text-sm font-semibold">
          {isNl ? "Eindvermogen" : "Projected Outcome"}
        </h3>
        <div className="space-y-2 text-sm tabular-nums">
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Totale eigen inleg" : "Total contributed"}</span>
            <span>{formatEur(result.contributed)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Betaalde TOB op aankopen" : "TOB paid on purchases"}</span>
            <span className="text-amber-500">− {formatEur(result.totalTobPaid)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Bruto eindwaarde (na TER)" : "Gross value (after TER)"}</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {formatEur(result.grossEndValue)}
            </span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>
              {isNl
                ? "10% meerwaardebelasting bij verkoop (na €10k vrijstelling)"
                : "10% exit CGT (after €10k exemption)"}
            </span>
            <span className="text-rose-500">− {formatEur(result.exitCgt)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-[var(--app-border)]">
            <span>{isNl ? "Netto eindvermogen" : "After-tax net wealth"}</span>
            <span className="text-emerald-500">
              {formatEur(result.afterTaxWealth)}
            </span>
          </div>
          <div className="flex justify-between text-xs text-slate-500">
            <span>{isNl ? "4% FIRE-opname / maand" : "4% FIRE withdrawal / month"}</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatEur(result.monthlySwr4Pct)} / {isNl ? "mnd" : "mo"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
