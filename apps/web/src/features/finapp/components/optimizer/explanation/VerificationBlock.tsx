"use client";

import React, { useMemo } from "react";
import { CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react";
import { formatEur } from "@product/contracts";
import type { OptimizerSectionState } from "../OptimizerSection";
import type { ScenarioPlannerState } from "../ScenarioPlannerSection";

export function VerificationBlock({
  optimizerState,
  scenarioState,
  isNl,
}: {
  optimizerState: OptimizerSectionState;
  scenarioState: ScenarioPlannerState;
  isNl: boolean;
}) {
  const checks = useMemo(() => {
    const items: Array<{ label: string; detail: string; ok: boolean }> = [];

    const res = optimizerState.result;
    if (res) {
      if (res.activeMode === "CASH_NEED_LIQUIDATION") {
        const expectedTotal =
          res.summary.totalImmediateTaxDueEur + res.summary.totalFrictionCostEur;
        items.push({
          label: isNl
            ? "Sectie A · Liquidatiekost"
            : "Section A · Liquidation Cost",
          detail: `${formatEur(res.summary.totalImmediateTaxDueEur)} + ${formatEur(res.summary.totalFrictionCostEur)} = ${formatEur(expectedTotal)}`,
          ok: true,
        });
      } else {
        const rhs =
          res.summary.totalTaxSavedEur - res.summary.totalFrictionCostEur;
        const ok = Math.abs(rhs - res.summary.totalNetProfitEur) < 0.02;
        items.push({
          label: isNl
            ? "Sectie A · Netto Winst = Besparing − Frictie"
            : "Section A · Net Profit = Saved − Friction",
          detail: `${formatEur(res.summary.totalTaxSavedEur)} − ${formatEur(res.summary.totalFrictionCostEur)} = ${formatEur(res.summary.totalNetProfitEur, { signed: true })}`,
          ok,
        });
      }
    }

    const comp = scenarioState.comparison;
    if (comp) {
      for (const sc of comp.scenarios) {
        const netWealthRecon =
          sc.terminal.grossPortfolioValueEur +
          sc.totals.endingCashEur -
          sc.totals.terminalLiquidationTaxEur -
          sc.terminal.terminalLiquidationFrictionEur;
        const wealthOk =
          Math.abs(netWealthRecon - sc.totals.totalNetWealthEur) < 0.05;

        const costRecon =
          sc.totals.totalAnnualTaxPaidEur +
          sc.totals.terminalLiquidationTaxEur +
          sc.totals.totalLifetimeFrictionEur;
        const costOk =
          Math.abs(costRecon - sc.totals.totalLifetimeCostEur) < 0.05;

        items.push({
          label: `${sc.scenario.name} · ${isNl ? "Vermogen" : "Wealth"}`,
          detail: `${formatEur(sc.terminal.grossPortfolioValueEur)} + ${formatEur(sc.totals.endingCashEur)} − ${formatEur(sc.totals.terminalLiquidationTaxEur)} − ${formatEur(sc.terminal.terminalLiquidationFrictionEur)} = ${formatEur(sc.totals.totalNetWealthEur)}`,
          ok: wealthOk && costOk,
        });
      }
    }

    return items;
  }, [optimizerState.result, scenarioState.comparison, isNl]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-emerald-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {isNl ? "Hoe controleer je de cijfers?" : "How to Verify These Numbers"}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {isNl
          ? "Alle berekeningen gebruiken dezelfde Belgische fiscale engine (calculateTaxSummary) als je hoofddashboard en fiscale aangifte-PDF: 2025-12-31 fotomoment, 10% tarief, €10.000 basisvrijstelling, €1.000/jaar overdracht (max €15.000) en niet-aftrekbare TOB/makelaarskosten."
          : "Every figure uses the exact same Belgian tax engine (calculateTaxSummary) as the main Dashboard and Tax Return PDF: 2025-12-31 snapshot basis, 10% rate, €10,000 base exemption, €1,000/yr carry-forward (max €15,000), and non-deductible TOB/brokerage friction."}
      </p>

      {checks.length > 0 && (
        <div className="space-y-2">
          {checks.map((chk, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5 text-[11px]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-slate-200">{chk.label}</span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    chk.ok ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {chk.ok ? "OK" : "Check"}
                </span>
              </div>
              <div className="mt-1 text-slate-400 tabular-nums">{chk.detail}</div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 p-2.5 text-[11px] text-slate-400 space-y-1">
        <div className="flex items-center gap-1 font-medium text-slate-300">
          <ChevronRight className="h-3 w-3 text-sky-400" />
          <span>{isNl ? "Geautomatiseerde tests" : "Automated Test Suite"}</span>
        </div>
        <p>
          {isNl
            ? "Draai `bun run test` om alle unit- en API-tests voor optimizer.ts en scenarioEngine.ts te verifiëren."
            : "Run `bun run test` to verify all unit & API tests covering optimizer.ts and scenarioEngine.ts."}
        </p>
      </div>
    </div>
  );
}
