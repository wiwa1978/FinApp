"use client";

import React, { useState } from "react";
import { Activity, Compass, TrendingDown } from "lucide-react";
import {
  DEFAULT_FIRE_BASE_PARAMS,
  type FireBaseParams,
} from "./fire/fireSimulations";
import { formatEur } from "@product/contracts";
import { FireTabShell, type FireShellTab } from "./fire/FireSharedControls";
import {
  CoastFireTab,
  DecumulationTab,
  MonteCarloTab,
} from "./fire/FireTabs";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";

type FireTabId = "decumulation" | "coast" | "montecarlo";

export function CompoundFireCalculator({ isNl }: { isNl: boolean }) {
  const [baseParams, setBaseParams] = useState<FireBaseParams>(
    DEFAULT_FIRE_BASE_PARAMS
  );
  const [activeTab, setActiveTab] = useState<FireTabId>("decumulation");

  const tabs: Array<FireShellTab<FireTabId>> = [
    {
      id: "decumulation",
      label: isNl ? "Opname & Pensioen" : "Drawdown & SWR",
      icon: TrendingDown,
    },
    {
      id: "coast",
      label: "Coast & Barista FIRE",
      icon: Compass,
    },
    {
      id: "montecarlo",
      label: "Monte Carlo",
      icon: Activity,
    },
  ];

  const netReturnPct = Math.max(0, baseParams.expectedReturnPct - baseParams.terPct);
  const explanation: CalculatorExplanation = {
    summary: isNl
      ? `De FIRE-simulatie rekent met ${formatEur(baseParams.initialCapitalEur)} startkapitaal, ${formatEur(baseParams.monthlyContributionEur)}/maand inleg en ${netReturnPct.toFixed(2)}% netto rendement na ${baseParams.terPct}% TER.`
      : `The FIRE simulation models ${formatEur(baseParams.initialCapitalEur)} starting capital, ${formatEur(baseParams.monthlyContributionEur)}/month contributions, and ${netReturnPct.toFixed(2)}% net return after ${baseParams.terPct}% TER.`,
    inputs: [
      {
        label: isNl ? "Startkapitaal" : "Initial capital",
        value: formatEur(baseParams.initialCapitalEur),
      },
      {
        label: isNl ? "Maandelijkse inleg" : "Monthly contribution",
        value: formatEur(baseParams.monthlyContributionEur),
        detail: isNl
          ? `+${baseParams.contributionGrowthPct}% jaarlijkse stijging`
          : `+${baseParams.contributionGrowthPct}% annual increase`,
      },
      {
        label: isNl ? "Inflatie & reële termen" : "Inflation & real terms",
        value: `${baseParams.inflationPct}%`,
        detail: baseParams.useRealTerms
          ? isNl ? "Uitkomsten gecorrigeerd voor inflatie" : "Results adjusted for inflation"
          : isNl ? "Nominale euro's" : "Nominal euros",
      },
    ],
    calculations: [
      {
        label: isNl ? "Netto jaarrendement" : "Net annual return",
        value: `${netReturnPct.toFixed(2)}%`,
        detail: `${baseParams.expectedReturnPct}% − ${baseParams.terPct}% TER`,
      },
      {
        label: isNl ? "Fiscale vrijstelling" : "Tax exemption",
        value: formatEur(baseParams.annualExemptionEur),
        detail: isNl
          ? `Jaarlijkse vrijstelling op ${baseParams.cgtRatePct}% meerwaardebelasting bij opname`
          : `Annual exemption on ${baseParams.cgtRatePct}% CGT during drawdown`,
      },
      {
        label: isNl ? "TOB-frictie" : "TOB friction",
        value: `${baseParams.tobPct}%`,
        detail: isNl
          ? "Toegepast bij aankooptransacties"
          : "Applied on buy transactions",
      },
    ],
    note: isNl
      ? "In België blijft een deel van je opname onbelast dankzij de jaarlijkse vrijstelling op gerealiseerde meerwaarden."
      : "In Belgium part of your annual drawdown stays tax-free thanks to the annual capital-gains exemption.",
  };

  return (
    <CalculatorExplainLayout isNl={isNl} explanation={explanation}>
      <FireTabShell
        tabs={tabs}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        params={baseParams}
        onParamsChange={setBaseParams}
        isNl={isNl}
        ariaLabel={isNl ? "FIRE-simulaties" : "FIRE simulations"}
      >
        {activeTab === "decumulation" && (
          <DecumulationTab base={baseParams} isNl={isNl} />
        )}
        {activeTab === "coast" && <CoastFireTab base={baseParams} isNl={isNl} />}
        {activeTab === "montecarlo" && (
          <MonteCarloTab base={baseParams} isNl={isNl} />
        )}
      </FireTabShell>
    </CalculatorExplainLayout>
  );
}
