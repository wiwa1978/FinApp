"use client";

import React from "react";
import { TrendingUp } from "lucide-react";
import type { ScenarioResult } from "@product/core";
import { formatEur } from "@product/contracts";
import type { ScenarioPlannerState } from "../ScenarioPlannerSection";

function describeScenarioStrategy(
  sc: ScenarioResult,
  isNl: boolean
): string {
  switch (sc.scenario.preset) {
    case "HOLD_BASELINE":
      return isNl
        ? "Geen tussentijdse verkopen. Winsten groeien onbelast door en alle open posities worden op het einde van het laatste jaar fictief verkocht (terminale liquidatie)."
        : "No intermediate trades. Gains compound untouched and all remaining holdings are liquidated at the end of the final year (terminal liquidation).";
    case "ANNUAL_HARVEST":
      return isNl
        ? "Voert elk jaar automatisch Tax-Gain Harvesting uit (verkoop & directe terugkoop) tot aan de beschikbare jaarlijkse vrijstelling om de fiscale kostbasis te verhogen."
        : "Automatically runs Tax-Gain Harvesting each year (sell & immediate rebuy) up to the available annual exemption to step up cost basis.";
    case "DO_NOTHING_2026_SELL_2027":
      return isNl
        ? "Slaat 2026 over om €1.000 ongebruikte vrijstelling over te dragen naar 2027, en realiseert daarna in 2027."
        : "Skips 2026 to bank €1,000 of unused exemption carry-forward into 2027, then realizes gains in 2027.";
    case "CUSTOM": {
      const count = sc.scenario.plannedTrades.length;
      return isNl
        ? `Eigen plan met ${count} geplande ${count === 1 ? "transactie" : "transacties"} verspreid over ${sc.startYear}–${sc.endYear}, gevolgd door terminale liquidatie.`
        : `Custom plan with ${count} scheduled ${count === 1 ? "trade" : "trades"} across ${sc.startYear}–${sc.endYear}, followed by terminal liquidation.`;
    }
  }
}

export function SectionBBlock({
  scenarioState,
  isNl,
  hideSectionPrefix = false,
}: {
  scenarioState: ScenarioPlannerState;
  isNl: boolean;
  hideSectionPrefix?: boolean;
}) {
  const { comparison, horizonYears, growthRatePercent } = scenarioState;

  if (!comparison || comparison.scenarios.length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
        {isNl
          ? "Sectie B wordt berekend..."
          : "Calculating multi-year scenarios..."}
      </div>
    );
  }

  const baseline =
    comparison.scenarios.find((s) => s.scenario.preset === "HOLD_BASELINE") ??
    comparison.scenarios[0]!;
  const winner =
    comparison.scenarios.find(
      (s) => s.scenario.id === comparison.bestScenarioId
    ) ?? comparison.scenarios[0]!;
  const winnerDelta =
    winner.totals.totalNetWealthEur - baseline.totals.totalNetWealthEur;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <TrendingUp className="h-4 w-4 text-sky-400" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
          {hideSectionPrefix
            ? isNl
              ? "Meerjarenoptimalisatie"
              : "Multi-Year Optimization"
            : isNl
              ? "Sectie B — Meerjarenscenario's"
              : "Section B — Multi-Year Scenarios"}
        </h3>
      </div>

      <p className="text-xs leading-relaxed text-slate-300">
        {isNl
          ? `Elk scenario start met een exacte kopie van je portefeuille en projecteert koersen ${horizonYears} jaar vooruit (${comparison.startYear}–${winner.endYear}) tegen ${growthRatePercent}% per jaar. Op 31/12/${winner.endYear} wordt alles fictief geliquideerd zodat elk scenario eerlijk vergeleken wordt op netto eindvermogen.`
          : `Each scenario clones your current portfolio and compounds prices over ${horizonYears} years (${comparison.startYear}–${winner.endYear}) at ${growthRatePercent}%/yr. On ${winner.endYear}-12-31 all remaining holdings are liquidated so strategies are compared apples-to-apples on after-tax, after-friction Total Net Wealth.`}
      </p>

      {/* Winner callout */}
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/25 p-3 text-xs">
        <div className="font-semibold text-emerald-300">
          {isNl ? "Beste strategie" : "Winning Strategy"}:{" "}
          {winner.scenario.name}
        </div>
        <div className="mt-1 text-slate-300 tabular-nums">
          {winner.scenario.id === baseline.scenario.id
            ? isNl
              ? `Behaalt het hoogste netto eindvermogen van ${formatEur(winner.totals.totalNetWealthEur)} met ${formatEur(winner.totals.totalLifetimeCostEur)} totale belasting + frictiekosten.`
              : `Achieves the highest Total Net Wealth of ${formatEur(winner.totals.totalNetWealthEur)} with ${formatEur(winner.totals.totalLifetimeCostEur)} total tax + friction.`
            : isNl
              ? `Levert ${formatEur(winner.totals.totalNetWealthEur)} op — dat is ${formatEur(winnerDelta, { signed: true })} meer dan Baseline (${formatEur(baseline.totals.totalNetWealthEur)}), omdat ${formatEur(baseline.totals.totalLifetimeTaxEur - winner.totals.totalLifetimeTaxEur)} minder belasting zwaarder doorweegt dan ${formatEur(winner.totals.totalLifetimeFrictionEur - baseline.totals.totalLifetimeFrictionEur)} extra frictiekosten.`
              : `Delivers ${formatEur(winner.totals.totalNetWealthEur)} — ${formatEur(winnerDelta, { signed: true })} vs. Baseline (${formatEur(baseline.totals.totalNetWealthEur)}), because ${formatEur(baseline.totals.totalLifetimeTaxEur - winner.totals.totalLifetimeTaxEur)} tax saved outweighs ${formatEur(winner.totals.totalLifetimeFrictionEur - baseline.totals.totalLifetimeFrictionEur)} extra friction.`}
        </div>
      </div>

      {/* Per-scenario real numbers */}
      <div className="space-y-2.5">
        {comparison.scenarios.map((sc) => {
          const delta =
            sc.totals.totalNetWealthEur - baseline.totals.totalNetWealthEur;
          const isBest = sc.scenario.id === comparison.bestScenarioId;
          return (
            <div
              key={sc.scenario.id}
              className={`rounded-lg border p-3 text-xs space-y-2 ${
                isBest
                  ? "border-emerald-500/35 bg-emerald-950/15"
                  : "border-slate-800 bg-slate-950/60"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-semibold text-slate-100">
                  {sc.scenario.name}
                </span>
                <span className="shrink-0 font-bold text-slate-50 tabular-nums">
                  {formatEur(sc.totals.totalNetWealthEur)}
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-400">
                {describeScenarioStrategy(sc, isNl)}
              </p>

              <div className="space-y-1 border-t border-slate-800/80 pt-2 text-[11px] tabular-nums">
                <div className="flex justify-between text-slate-400">
                  <span>{isNl ? "Eindportefeuille (bruto)" : "Terminal portfolio (gross)"}</span>
                  <span className="text-slate-200">
                    {formatEur(sc.terminal.grossPortfolioValueEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>{isNl ? "Cash saldo (einde)" : "Ending cash"}</span>
                  <span className="text-slate-200">
                    {formatEur(sc.totals.endingCashEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>
                    {isNl
                      ? `Terminale belasting (op ${formatEur(sc.terminal.unrealizedGainEur)} winst)`
                      : `Terminal tax (on ${formatEur(sc.terminal.unrealizedGainEur)} gain)`}
                  </span>
                  <span className="text-rose-300">
                    −{formatEur(sc.totals.terminalLiquidationTaxEur)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>{isNl ? "Terminale frictiekosten" : "Terminal friction"}</span>
                  <span className="text-slate-300">
                    −{formatEur(sc.terminal.terminalLiquidationFrictionEur)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800/60 pt-1 text-slate-300">
                  <span>{isNl ? "Benutte vrijstelling / CF einde" : "Exemption used / Ending CF"}</span>
                  <span>
                    <span className="text-emerald-300">
                      {formatEur(sc.totals.totalExemptionUsedEur)}
                    </span>{" "}
                    /{" "}
                    <span className="text-sky-300">
                      {formatEur(sc.totals.endingCarryForwardEur)}
                    </span>
                  </span>
                </div>
                {Math.abs(delta) > 0.01 && (
                  <div className="flex justify-between text-slate-400">
                    <span>{isNl ? "Verschil t.o.v. Baseline" : "Delta vs. Baseline"}</span>
                    <span
                      className={
                        delta > 0 ? "text-emerald-300" : "text-rose-300"
                      }
                    >
                      {formatEur(delta, { signed: true })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
