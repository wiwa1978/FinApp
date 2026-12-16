"use client";

import React, { useMemo, useState } from "react";
import { formatEur } from "@product/contracts";

interface AmortizationYearRow {
  year: number;
  annualRatePct: number;
  avgMonthlyPayment: number;
  principalPaid: number;
  interestPaid: number;
  endingBalance: number;
}

export function MortgageCalculator({ isNl }: { isNl: boolean }) {
  const [purchasePrice, setPurchasePrice] = useState("350000");
  const [renovation, setRenovation] = useState("25000");
  const [regFeePct, setRegFeePct] = useState("2");
  const [downPayment, setDownPayment] = useState("70000");
  const [termYears, setTermYears] = useState("20");
  const [startRatePct, setStartRatePct] = useState("3.20");
  const [rateCapPct, setRateCapPct] = useState("0");
  const [annualRateStepPct, setAnnualRateStepPct] = useState("0.25");

  const [includeRental, setIncludeRental] = useState(false);
  const [monthlyRent, setMonthlyRent] = useState("1250");
  const [netRentFactorPct, setNetRentFactorPct] = useState("80");
  const [showSchedule, setShowSchedule] = useState(false);

  const result = useMemo(() => {
    const price = Math.max(0, Number(purchasePrice) || 0);
    const reno = Math.max(0, Number(renovation) || 0);
    const regPct = Math.max(0, Number(regFeePct) || 0) / 100;
    const regCosts = price * regPct;
    const totalProjectCost = price + reno + regCosts;
    const ownFunds = Math.max(0, Number(downPayment) || 0);
    const loanAmount = Math.max(0, totalProjectCost - ownFunds);

    const years = Math.min(40, Math.max(1, Math.round(Number(termYears) || 20)));
    const totalMonths = years * 12;
    const startRate = Math.max(0, Number(startRatePct) || 0) / 100;
    const cap = Math.max(0, Number(rateCapPct) || 0) / 100;
    const step = (Number(annualRateStepPct) || 0) / 100;

    let balance = loanAmount;
    let minMonthly = Infinity;
    let maxMonthly = 0;
    let sumMonthly = 0;
    let totalInterest = 0;
    const yearlyRows: AmortizationYearRow[] = [];

    for (let y = 1; y <= years; y += 1) {
      const uncapped = startRate + (y - 1) * step;
      const annualRate =
        cap > 0
          ? Math.min(startRate + cap, Math.max(Math.max(0, startRate - cap), uncapped))
          : startRate;
      const monthlyRate = annualRate / 12;

      let yearPrincipal = 0;
      let yearInterest = 0;
      let yearPayments = 0;

      for (let m = 0; m < 12; m += 1) {
        const monthIndex = (y - 1) * 12 + m;
        const remainingMonths = totalMonths - monthIndex;
        if (balance <= 1e-6 || remainingMonths <= 0) break;

        let payment = 0;
        if (monthlyRate === 0) {
          payment = balance / remainingMonths;
        } else {
          const factor = Math.pow(1 + monthlyRate, remainingMonths);
          payment = (balance * (monthlyRate * factor)) / (factor - 1);
        }

        const interest = balance * monthlyRate;
        const principal = Math.min(balance, payment - interest);
        balance = Math.max(0, balance - principal);

        yearPrincipal += principal;
        yearInterest += interest;
        yearPayments += payment;
        totalInterest += interest;

        minMonthly = Math.min(minMonthly, payment);
        maxMonthly = Math.max(maxMonthly, payment);
        sumMonthly += payment;
      }

      yearlyRows.push({
        year: y,
        annualRatePct: annualRate * 100,
        avgMonthlyPayment: yearPayments / 12,
        principalPaid: yearPrincipal,
        interestPaid: yearInterest,
        endingBalance: balance,
      });
    }

    const avgMonthly = totalMonths > 0 ? sumMonthly / totalMonths : 0;
    if (minMonthly === Infinity) minMonthly = 0;
    const totalRepaid = loanAmount + totalInterest;

    const grossRent = Math.max(0, Number(monthlyRent) || 0);
    const netFactor = Math.min(100, Math.max(0, Number(netRentFactorPct) || 80)) / 100;
    const netMonthlyRent = grossRent * netFactor;
    const monthlyTopUp = avgMonthly - netMonthlyRent;
    const grossYieldPct = totalProjectCost > 0 ? ((grossRent * 12) / totalProjectCost) * 100 : 0;
    const netYieldPct = totalProjectCost > 0 ? ((netMonthlyRent * 12) / totalProjectCost) * 100 : 0;

    return {
      regCosts,
      totalProjectCost,
      loanAmount,
      totalMonths,
      minMonthly,
      maxMonthly,
      avgMonthly,
      totalInterest,
      totalRepaid,
      yearlyRows,
      grossRent,
      netMonthlyRent,
      monthlyTopUp,
      grossYieldPct,
      netYieldPct,
    };
  }, [
    purchasePrice,
    renovation,
    regFeePct,
    downPayment,
    termYears,
    startRatePct,
    rateCapPct,
    annualRateStepPct,
    monthlyRent,
    netRentFactorPct,
  ]);

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Left: Property & Loan Inputs */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h3 className="text-sm font-semibold">
            {isNl
              ? "Aankoop & Hypothecaire lening"
              : "Property Purchase & Mortgage"}
          </h3>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Aankoopprijs (€)" : "Purchase price (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="5000"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Renovatiebudget (€)" : "Renovation budget (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="2500"
                value={renovation}
                onChange={(e) => setRenovation(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Registratie & notaris (%)" : "Registration & notary (%)"}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  max="25"
                  step="0.5"
                  value={regFeePct}
                  onChange={(e) => setRegFeePct(e.target.value)}
                  className={inputCls}
                />
                {[
                  { label: "2%", val: "2" },
                  { label: "12%", val: "12" },
                  { label: "12.5%", val: "12.5" },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => setRegFeePct(preset.val)}
                    className={`rounded-lg border px-2 text-xs font-medium transition ${
                      regFeePct === preset.val
                        ? "border-emerald-500 bg-emerald-500/10 text-emerald-500"
                        : "border-slate-200 text-slate-500 dark:border-[var(--app-border)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Eigen inbreng (€)" : "Down payment (€)"}
              </label>
              <input
                type="number"
                min="0"
                step="5000"
                value={downPayment}
                onChange={(e) => setDownPayment(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Looptijd (jaar)" : "Term (years)"}
              </label>
              <input
                type="number"
                min="1"
                max="40"
                value={termYears}
                onChange={(e) => setTermYears(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Start rentepercentage (%)" : "Starting interest rate (%)"}
              </label>
              <input
                type="number"
                min="0"
                max="20"
                step="0.05"
                value={startRatePct}
                onChange={(e) => setStartRatePct(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                {isNl ? "Variabele cap (% · 0 = vast)" : "Variable cap (% · 0 = fixed)"}
              </label>
              <input
                type="number"
                min="0"
                max="10"
                step="0.25"
                value={rateCapPct}
                onChange={(e) => setRateCapPct(e.target.value)}
                className={inputCls}
              />
            </div>
            {Number(rateCapPct) > 0 && (
              <div>
                <label className="mb-1 block text-xs text-slate-500">
                  {isNl ? "Jaarlijkse rentestap (%)" : "Annual rate step (%)"}
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={annualRateStepPct}
                  onChange={(e) => setAnnualRateStepPct(e.target.value)}
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={includeRental}
                onChange={(e) => setIncludeRental(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>
                {isNl
                  ? "Verhuur / Tweede woning cashflow berekenen"
                  : "Include rental / second-home cashflow"}
              </span>
            </label>

            {includeRental && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl ? "Bruto huur / maand (€)" : "Gross monthly rent (€)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-500">
                    {isNl
                      ? "Netto factor (na KI/leegstand %)"
                      : "Net factor (after KI/vacancy %)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={netRentFactorPct}
                    onChange={(e) => setNetRentFactorPct(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: Summary Results */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <h3 className="text-sm font-semibold">
            {isNl ? "Overzicht lening & kosten" : "Loan & Cost Summary"}
          </h3>
          <div className="space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Registratie & notaris" : "Registration & notary"}</span>
              <span>{formatEur(result.regCosts)}</span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Totale projectkost" : "Total project cost"}</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {formatEur(result.totalProjectCost)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Te lenen bedrag" : "Loan amount"}</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatEur(result.loanAmount)}
              </span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-[var(--app-border)]">
              <span>
                {isNl ? "Maandelijkse aflossing" : "Monthly payment"}
              </span>
              <span className="text-emerald-500">
                {formatEur(result.avgMonthly)}
              </span>
            </div>
            {Number(rateCapPct) > 0 && (
              <div className="flex justify-between text-xs text-slate-500">
                <span>{isNl ? "Bandbreedte (min – max)" : "Range (min – max)"}</span>
                <span>
                  {formatEur(result.minMonthly)} – {formatEur(result.maxMonthly)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>
                {isNl
                  ? `Totaal intrest (${result.totalMonths} mnd)`
                  : `Total interest (${result.totalMonths} mo)`}
              </span>
              <span className="text-amber-500">
                {formatEur(result.totalInterest)}
              </span>
            </div>
            <div className="flex justify-between text-slate-500">
              <span>{isNl ? "Totaal afbetaald" : "Total repaid"}</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatEur(result.totalRepaid)}
              </span>
            </div>

            {includeRental && (
              <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 dark:border-[var(--app-border)]">
                <div className="flex justify-between text-slate-500">
                  <span>{isNl ? "Geschatte netto huur / mnd" : "Est. net rent / mo"}</span>
                  <span className="text-emerald-500">
                    {formatEur(result.netMonthlyRent)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>{isNl ? "Maandelijkse opleg" : "Monthly top-up (opleg)"}</span>
                  <span
                    className={
                      result.monthlyTopUp > 0 ? "text-amber-500" : "text-emerald-500"
                    }
                  >
                    {formatEur(result.monthlyTopUp, { signed: true })}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500">
                  <span>{isNl ? "Bruto / netto huurrendement" : "Gross / net yield"}</span>
                  <span>
                    {result.grossYieldPct.toFixed(2)}% / {result.netYieldPct.toFixed(2)}%
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowSchedule((prev) => !prev)}
            className="text-xs font-medium text-blue-600 hover:underline dark:text-[var(--app-accent-text)]"
          >
            {showSchedule
              ? isNl
                ? "Verberg aflossingstabel"
                : "Hide amortization schedule"
              : isNl
                ? "Toon jaarlijkse aflossingstabel"
                : "Show yearly amortization schedule"}
          </button>
        </div>
      </div>

      {showSchedule && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
          <table className="w-full text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]">
                <th className="px-4 py-2.5">{isNl ? "Jaar" : "Year"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Rente" : "Rate"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Maandbedrag" : "Monthly"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Kapitaal" : "Principal"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Intrest" : "Interest"}</th>
                <th className="px-4 py-2.5 text-right">{isNl ? "Eindsaldo" : "Ending balance"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {result.yearlyRows.map((row) => (
                <tr key={row.year}>
                  <td className="px-4 py-2 font-medium">{row.year}</td>
                  <td className="px-4 py-2 text-right">{row.annualRatePct.toFixed(2)}%</td>
                  <td className="px-4 py-2 text-right">{formatEur(row.avgMonthlyPayment)}</td>
                  <td className="px-4 py-2 text-right text-emerald-500">
                    {formatEur(row.principalPaid)}
                  </td>
                  <td className="px-4 py-2 text-right text-amber-500">
                    {formatEur(row.interestPaid)}
                  </td>
                  <td className="px-4 py-2 text-right font-medium">
                    {formatEur(row.endingBalance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
