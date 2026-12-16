"use client";

import React, { useState } from "react";
import { BookOpen } from "lucide-react";
import type { OptimizerResult } from "@product/core";
import { formatEur } from "@product/contracts";

export function DoNothingBlock({
  result,
  taxYear,
  isNl,
}: {
  result: OptimizerResult | null;
  taxYear: number;
  isNl: boolean;
}) {
  const [selectedMode, setSelectedMode] = useState<"DO_NOTHING" | "HARVEST">(
    "DO_NOTHING"
  );
  const [newGain2027Input, setNewGain2027Input] = useState("0");

  if (!result) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4 text-xs text-slate-400">
        {isNl
          ? "Bezig met laden van je portefeuillegegevens..."
          : "Loading your portfolio data..."}
      </div>
    );
  }

  const s = result.summary;
  const gain2026 = Math.max(0, s.totalHarvestedGainEur);
  const newGain2027 = Math.max(0, Number(newGain2027Input) || 0);

  const isHarvest = selectedMode === "HARVEST";
  const soldGain2026 = isHarvest ? gain2026 : 0;
  const cost2026 = isHarvest ? s.totalFrictionCostEur : 0;
  const carryTo2027 = isHarvest
    ? Math.min(1000, s.remainingExemptionAfterEur)
    : Math.min(1000, s.remainingExemptionBeforeEur);

  const totalGain2027 = isHarvest ? newGain2027 : gain2026 + newGain2027;
  const exemption2027 = 10000 + carryTo2027;
  const taxable2027 = Math.max(0, totalGain2027 - exemption2027);
  const tax2027 = taxable2027 * 0.1;
  const totalCostBothYears = cost2026 + tax2027;
  const taxSaved2026 = soldGain2026 * 0.1;
  const taxSaved2027 = Math.min(totalGain2027, exemption2027) * 0.1;
  const totalTaxSavedBothYears = taxSaved2026 + taxSaved2027;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 text-slate-300" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {isNl
            ? `Berekening ${taxYear} → ${taxYear + 1}`
            : `Calculation ${taxYear} → ${taxYear + 1}`}
        </h3>
      </div>

      {/* Toggle: Do nothing vs Optimize */}
      <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-[11px] font-medium">
        <button
          type="button"
          onClick={() => setSelectedMode("DO_NOTHING")}
          className={`rounded-md px-2.5 py-1.5 transition ${
            !isHarvest
              ? "bg-slate-800 text-slate-100"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          {isNl ? `Niets doen (${taxYear})` : `Do nothing (${taxYear})`}
        </button>
        <button
          type="button"
          onClick={() => setSelectedMode("HARVEST")}
          className={`rounded-md px-2.5 py-1.5 transition ${
            isHarvest
              ? "bg-emerald-500/20 text-emerald-300"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          {isNl ? `Oogsten (${taxYear})` : `Optimize (${taxYear})`}
        </button>
      </div>

      {/* Adjustable 2027 new gain input */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs">
        <label htmlFor="do-nothing-2027-gain" className="text-slate-300">
          {isNl
            ? `Nieuwe winst in ${taxYear + 1} (€)`
            : `New gain in ${taxYear + 1} (€)`}
        </label>
        <input
          id="do-nothing-2027-gain"
          type="number"
          min="0"
          step="500"
          value={newGain2027Input}
          onChange={(e) => setNewGain2027Input(e.target.value)}
          className="w-28 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-right font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
        />
      </div>

      {/* Year 1: 2026 */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="font-semibold text-slate-200">
          {isNl ? `1. In ${taxYear}` : `1. In ${taxYear}`}
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Gerealiseerde winst" : "Realized gain"}</span>
          <span className="text-slate-200">{formatEur(soldGain2026)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl ? "Belastingbesparing (10%)" : "Tax saved (10%)"}
          </span>
          <span className={isHarvest ? "text-emerald-300" : "text-slate-400"}>
            {formatEur(soldGain2026 * 0.1)}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `Beurstaks & kosten${isHarvest ? " (2×)" : ""}`
              : `TOB & fees${isHarvest ? " (2×)" : ""}`}
          </span>
          <span className={cost2026 > 0 ? "text-amber-300" : "text-slate-200"}>
            {formatEur(cost2026)}
          </span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Meerwaardebelasting" : "Capital gains tax"}</span>
          <span className="text-emerald-300">{formatEur(0)}</span>
        </div>
      </div>

      {/* Year 2: 2027 */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="font-semibold text-slate-200">
          {isNl
            ? `2. In ${taxYear + 1} (verkoop + ${formatEur(newGain2027)} nieuwe groei)`
            : `2. In ${taxYear + 1} (sell + ${formatEur(newGain2027)} new gain)`}
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Totale winst om aan te geven" : "Total gain to report"}</span>
          <span className="text-slate-200">{formatEur(totalGain2027)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `− Basisvrijstelling ${taxYear + 1}`
              : `− Base exemption ${taxYear + 1}`}
          </span>
          <span className="text-slate-200">− {formatEur(10000)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>
            {isNl
              ? `− Overdracht uit ${taxYear} (max €1.000)`
              : `− Carry-over from ${taxYear} (max €1,000)`}
          </span>
          <span className="text-emerald-300">− {formatEur(carryTo2027)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "= Belastbare winst" : "= Taxable gain"}</span>
          <span className="text-slate-200">{formatEur(taxable2027)}</span>
        </div>
        <div className="flex justify-between text-slate-400">
          <span>{isNl ? "Te betalen belasting (10%)" : "Tax due (10%)"}</span>
          <span className={tax2027 > 0 ? "text-rose-400" : "text-emerald-300"}>
            {formatEur(tax2027)}
          </span>
        </div>
      </div>

      {/* Total across both years */}
      <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between font-semibold">
          <span className="text-slate-200">
            {isNl
              ? `Totale kost (${taxYear} + ${taxYear + 1})`
              : `Total cost (${taxYear} + ${taxYear + 1})`}
          </span>
          <span className={isHarvest ? "text-emerald-400" : "text-rose-400"}>
            {formatEur(totalCostBothYears)}
          </span>
        </div>
        <div className="flex items-center justify-between border-t border-slate-800 pt-1.5 font-semibold">
          <span className="text-slate-200">
            {isNl
              ? `Totale belastingbesparing (${taxYear} + ${taxYear + 1})`
              : `Total tax savings (${taxYear} + ${taxYear + 1})`}
          </span>
          <span className="text-emerald-400">
            {formatEur(totalTaxSavedBothYears)}
          </span>
        </div>
      </div>
    </div>
  );
}
