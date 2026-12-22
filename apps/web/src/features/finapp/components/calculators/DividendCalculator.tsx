"use client";

import React, { useMemo, useState } from "react";
import { formatEur } from "@product/contracts";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";

export function DividendCalculator({ isNl }: { isNl: boolean }) {
  const [grossDividend, setGrossDividend] = useState("1000");
  const [foreignRatePct, setForeignRatePct] = useState("15");
  const [belgianRvPct, setBelgianRvPct] = useState("30");
  const [priorClaimed, setPriorClaimed] = useState("0");

  const result = useMemo(() => {
    const gross = Math.max(0, Number(grossDividend) || 0);
    const foreignRate = Math.min(100, Math.max(0, Number(foreignRatePct) || 0)) / 100;
    const belgianRate = Math.min(100, Math.max(0, Number(belgianRvPct) || 0)) / 100;
    const prior = Math.max(0, Number(priorClaimed) || 0);

    const foreignTax = gross * foreignRate;
    const afterForeign = gross - foreignTax;
    const belgianRv = afterForeign * belgianRate;
    const netReceived = afterForeign - belgianRv;
    const totalTax = foreignTax + belgianRv;
    const effectiveRatePct = gross > 0 ? (totalTax / gross) * 100 : 0;

    const maxAnnualExemptionEur = 833;
    const remainingExemptBase = Math.max(0, maxAnnualExemptionEur - prior);
    const reclaimableRv = Math.min(belgianRv, remainingExemptBase * belgianRate);
    const finalNetAfterReclaim = netReceived + reclaimableRv;

    return {
      gross,
      foreignTax,
      belgianRv,
      netReceived,
      effectiveRatePct,
      reclaimableRv,
      finalNetAfterReclaim,
    };
  }, [grossDividend, foreignRatePct, belgianRvPct, priorClaimed]);

  const inputCls =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]";

  const explanation: CalculatorExplanation = {
    summary: isNl
      ? `Van ${formatEur(result.gross)} bruto dividend hou je netto ${formatEur(result.netReceived)} over (${result.effectiveRatePct.toFixed(1)}% belastingdruk), en ${formatEur(result.finalNetAfterReclaim)} na recuperatie via de aangifte.`
      : `Out of ${formatEur(result.gross)} gross dividend you keep ${formatEur(result.netReceived)} net (${result.effectiveRatePct.toFixed(1)}% tax drag), rising to ${formatEur(result.finalNetAfterReclaim)} after tax-return recovery.`,
    inputs: [
      {
        label: isNl ? "Bruto dividend" : "Gross dividend",
        value: formatEur(result.gross),
      },
      {
        label: isNl ? "Buitenlandse bronbelasting" : "Foreign withholding",
        value: `${Number(foreignRatePct) || 0}%`,
        detail: isNl
          ? `Wordt eerst afgehouden: −${formatEur(result.foreignTax)}`
          : `Deducted first: −${formatEur(result.foreignTax)}`,
      },
      {
        label: isNl ? "Belgische RV" : "Belgian RV",
        value: `${Number(belgianRvPct) || 0}%`,
        detail: isNl
          ? `Toegepast op het netto-grensoverschrijdend bedrag (${formatEur(result.gross - result.foreignTax)})`
          : `Applied to post-foreign amount (${formatEur(result.gross - result.foreignTax)})`,
      },
    ],
    calculations: [
      {
        label: isNl ? "Netto ontvangen op rekening" : "Net received",
        value: formatEur(result.netReceived),
        detail: `${formatEur(result.gross)} − ${formatEur(result.foreignTax)} − ${formatEur(result.belgianRv)}`,
      },
      {
        label: isNl ? "Recupereerbare RV" : "Reclaimable RV",
        value: `+${formatEur(result.reclaimableRv)}`,
        detail: isNl
          ? `Resterende vrijstellingskorf: ${formatEur(Math.max(0, 833 - (Number(priorClaimed) || 0)))} van €833`
          : `Remaining exemption cap: ${formatEur(Math.max(0, 833 - (Number(priorClaimed) || 0)))} of €833`,
      },
      {
        label: isNl ? "Eindresultaat na aangifte" : "Final net after recovery",
        value: formatEur(result.finalNetAfterReclaim),
      },
    ],
    note: isNl
      ? "In België kan je jaarlijks op de eerste €833 aan dividenden de ingehouden RV terugvorderen via je personenbelasting."
      : "In Belgium you can reclaim withheld RV on the first €833 of eligible dividends per year via your personal tax return.",
  };

  return (
    <CalculatorExplainLayout isNl={isNl} explanation={explanation}>
      <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h3 className="text-sm font-semibold">
          {isNl
            ? "Roerende Voorheffing & Vrijstelling"
            : "Dividend Withholding & Recovery"}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Bruto dividend (€)" : "Gross dividend (€)"}
            </label>
            <input
              type="number"
              min="0"
              step="50"
              value={grossDividend}
              onChange={(e) => setGrossDividend(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Buitenlandse bronbelasting (%)" : "Foreign withholding (%)"}
            </label>
            <select
              value={foreignRatePct}
              onChange={(e) => setForeignRatePct(e.target.value)}
              className={inputCls}
            >
              <option value="0">0% (BE / IE ETF)</option>
              <option value="15">15% (US W-8BEN / NL)</option>
              <option value="26.375">26.375% (DE)</option>
              <option value="30">30% (FR / US zonder W-8BEN)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Belgische RV (%)" : "Belgian RV (%)"}
            </label>
            <input
              type="number"
              min="0"
              max="50"
              value={belgianRvPct}
              onChange={(e) => setBelgianRvPct(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-slate-500">
              {isNl ? "Al vrijgesteld dividend (€)" : "Already claimed exempt (€)"}
            </label>
            <input
              type="number"
              min="0"
              max="833"
              value={priorClaimed}
              onChange={(e) => setPriorClaimed(e.target.value)}
              className={inputCls}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
        <h3 className="text-sm font-semibold">
          {isNl ? "Netto-opbrengst & Recuperatie" : "Net Yield & Tax Recovery"}
        </h3>
        <div className="space-y-2 text-sm tabular-nums">
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Buitenlandse bronbelasting" : "Foreign withholding"}</span>
            <span className="text-rose-500">− {formatEur(result.foreignTax)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Belgische roerende voorheffing" : "Belgian RV"}</span>
            <span className="text-rose-500">− {formatEur(result.belgianRv)}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>{isNl ? "Netto op rekening" : "Net cash received"}</span>
            <span className="font-medium text-slate-900 dark:text-white">
              {formatEur(result.netReceived)} ({result.effectiveRatePct.toFixed(1)}%{" "}
              {isNl ? "belastingdruk" : "tax drag"})
            </span>
          </div>
          <div className="flex justify-between text-emerald-500">
            <span>
              {isNl
                ? "Recupereerbaar via personenbelasting (korf €833)"
                : "Reclaimable via tax return (€833 cap)"}
            </span>
            <span className="font-semibold">+ {formatEur(result.reclaimableRv)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-[var(--app-border)]">
            <span>{isNl ? "Eindresultaat na recuperatie" : "Final net after recovery"}</span>
            <span className="text-emerald-500">
              {formatEur(result.finalNetAfterReclaim)}
            </span>
          </div>
        </div>
      </div>
      </div>
    </CalculatorExplainLayout>
  );
}
