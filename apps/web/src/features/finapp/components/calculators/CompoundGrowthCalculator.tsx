"use client";

import React, { useState } from "react";
import { Layers, TrendingUp } from "lucide-react";
import {
  DEFAULT_FIRE_BASE_PARAMS,
  type FireBaseParams,
} from "./fire/fireSimulations";
import { formatEur } from "@product/contracts";
import { FireTabShell, type FireShellTab } from "./fire/FireSharedControls";
import { AccumulationTab, BelgianWrappersTab } from "./fire/FireTabs";
import {
  CalculatorExplainLayout,
  type CalculatorExplanation,
} from "./CalculatorExplainPane";

type CompoundTabId = "accumulation" | "wrappers";

export function CompoundGrowthCalculator({ isNl }: { isNl: boolean }) {
  const [baseParams, setBaseParams] = useState<FireBaseParams>(
    DEFAULT_FIRE_BASE_PARAMS
  );
  const [activeTab, setActiveTab] = useState<CompoundTabId>("accumulation");

  const tabs: Array<FireShellTab<CompoundTabId>> = [
    {
      id: "accumulation",
      label: isNl ? "Opbouw & Harvesting" : "Accumulation & Harvesting",
      icon: TrendingUp,
    },
    {
      id: "wrappers",
      label: isNl ? "Belgische Vehikels" : "Belgian Wrappers",
      icon: Layers,
    },
  ];

  const netReturnPct = Math.max(0, baseParams.expectedReturnPct - baseParams.terPct);
  const explanation: CalculatorExplanation = {
    summary: isNl
      ? `Met ${formatEur(baseParams.initialCapitalEur)} startkapitaal en ${formatEur(baseParams.monthlyContributionEur)}/maand groeit je vermogen tegen ${netReturnPct.toFixed(2)}% netto rendement (na ${baseParams.terPct}% TER).`
      : `Starting with ${formatEur(baseParams.initialCapitalEur)} and ${formatEur(baseParams.monthlyContributionEur)}/month, your portfolio compounds at ${netReturnPct.toFixed(2)}% net return (after ${baseParams.terPct}% TER).`,
    inputs: [
      {
        label: isNl ? "Startkapitaal" : "Initial capital",
        value: formatEur(baseParams.initialCapitalEur),
      },
      {
        label: isNl ? "Maandelijkse inleg" : "Monthly contribution",
        value: formatEur(baseParams.monthlyContributionEur),
        detail: isNl
          ? `+${baseParams.contributionGrowthPct}% jaarlijkse groei`
          : `+${baseParams.contributionGrowthPct}% annual step-up`,
      },
      {
        label: isNl ? "Verwacht rendement & TER" : "Expected return & TER",
        value: `${baseParams.expectedReturnPct}% / ${baseParams.terPct}%`,
        detail: isNl
          ? `Netto jaarlijks rendement: ${netReturnPct.toFixed(2)}%`
          : `Net annual return: ${netReturnPct.toFixed(2)}%`,
      },
    ],
    calculations: [
      {
        label: isNl ? "TOB per aankoop" : "TOB per buy",
        value: `${baseParams.tobPct}%`,
        detail: isNl
          ? "Wordt bij elke maandelijkse aankoop afgehouden"
          : "Deducted on every monthly purchase",
      },
      {
        label: isNl ? "Meerwaardebelasting" : "Capital gains tax",
        value: `${baseParams.cgtRatePct}%`,
        detail: isNl
          ? `Jaarlijkse vrijstelling: ${formatEur(baseParams.annualExemptionEur)} (tax-loss/gain harvesting)`
          : `Annual exemption: ${formatEur(baseParams.annualExemptionEur)} (harvesting)`,
      },
      {
        label: isNl ? "Inflatiecorrectie" : "Inflation",
        value: `${baseParams.inflationPct}%`,
        detail: baseParams.useRealTerms
          ? isNl ? "Bedragen getoond in koopkracht van vandaag" : "Shown in today's purchasing power"
          : isNl ? "Bedragen getoond in nominale euro's" : "Shown in nominal euros",
      },
    ],
    note: isNl
      ? "Door jaarlijks winst binnen de €10.000-vrijstelling te oogsten verhoog je je fiscale aankoopprijs en verlaag je de latere 10%-eindbelasting."
      : "Harvesting gains within the €10,000 annual exemption raises your cost basis and reduces future 10% exit tax.",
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
        ariaLabel={isNl ? "Samengestelde groei" : "Compounding Growth"}
      >
        {activeTab === "accumulation" && (
          <AccumulationTab base={baseParams} isNl={isNl} />
        )}
        {activeTab === "wrappers" && (
          <BelgianWrappersTab base={baseParams} isNl={isNl} />
        )}
      </FireTabShell>
    </CalculatorExplainLayout>
  );
}
