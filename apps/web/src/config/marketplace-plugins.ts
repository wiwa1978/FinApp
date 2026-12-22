export type CalculatorPluginId =
  | "calc-cgt"
  | "calc-tob"
  | "calc-dividend"
  | "calc-compound"
  | "calc-fire"
  | "calc-allocation"
  | "calc-mortgage";

export type CalculatorTabId =
  | "cgt"
  | "tob"
  | "dividend"
  | "compound"
  | "fire"
  | "allocation"
  | "mortgage";

export type PlanTierHint = "pro";

export interface MarketplacePluginDefinition {
  id: CalculatorPluginId;
  tab: CalculatorTabId;
  url: string;
  iconKey:
    | "Calculator"
    | "Landmark"
    | "Coins"
    | "TrendingUp"
    | "Flame"
    | "PieChart"
    | "Home";
  requiredCapability: string;
  suggestedTier: PlanTierHint;
  titleNl: string;
  titleEn: string;
  descriptionNl: string;
  descriptionEn: string;
  categoryNl: string;
  categoryEn: string;
}

export const MARKETPLACE_PLUGINS: readonly MarketplacePluginDefinition[] = [
  {
    id: "calc-cgt",
    tab: "cgt",
    url: "/extensions/calculators?tab=cgt",
    iconKey: "Landmark",
    requiredCapability: "finapp.calculators.basic",
    suggestedTier: "pro",
    titleNl: "10% Meerwaardebelasting",
    titleEn: "10% Capital Gains Tax",
    descriptionNl: "Bereken 10% CGT met 2025-fotomoment & vrijstelling",
    descriptionEn: "Estimate 10% CGT with 2025 snapshot & exemption",
    categoryNl: "Fiscaal",
    categoryEn: "Tax",
  },
  {
    id: "calc-tob",
    tab: "tob",
    url: "/extensions/calculators?tab=tob",
    iconKey: "Calculator",
    requiredCapability: "finapp.calculators.basic",
    suggestedTier: "pro",
    titleNl: "TOB & Broker Comparator",
    titleEn: "TOB & Broker Comparator",
    descriptionNl: "Vergelijk beurstaks, makelaarsloon & FX (DEGIRO/Bolero/Saxo)",
    descriptionEn: "Compare TOB, brokerage & FX (DEGIRO/Bolero/Saxo)",
    categoryNl: "Kosten",
    categoryEn: "Fees",
  },
  {
    id: "calc-dividend",
    tab: "dividend",
    url: "/extensions/calculators?tab=dividend",
    iconKey: "Coins",
    requiredCapability: "finapp.calculators.dividend",
    suggestedTier: "pro",
    titleNl: "Dividend RV & Recuperatie",
    titleEn: "Dividend RV & Recovery",
    descriptionNl: "Bronbelasting, 30% RV en €833 vrijstelling berekenen",
    descriptionEn: "Withholding tax, 30% RV & €833 exemption recovery",
    categoryNl: "Fiscaal",
    categoryEn: "Tax",
  },
  {
    id: "calc-compound",
    tab: "compound",
    url: "/extensions/calculators?tab=compound",
    iconKey: "TrendingUp",
    requiredCapability: "finapp.calculators.basic",
    suggestedTier: "pro",
    titleNl: "Samengestelde groei",
    titleEn: "Compounding Growth",
    descriptionNl: "Opbouw na TER, TOB, harvesting & Belgische vehikels",
    descriptionEn: "Growth after TER, TOB, harvesting & Belgian wrappers",
    categoryNl: "Vermogen",
    categoryEn: "Wealth",
  },
  {
    id: "calc-fire",
    tab: "fire",
    url: "/extensions/calculators?tab=fire",
    iconKey: "Flame",
    requiredCapability: "finapp.calculators.advanced",
    suggestedTier: "pro",
    titleNl: "FIRE Planner",
    titleEn: "FIRE Planner",
    descriptionNl: "Opname & SWR, Coast/Barista FIRE & Monte Carlo",
    descriptionEn: "Drawdown & SWR, Coast/Barista FIRE & Monte Carlo",
    categoryNl: "Vermogen",
    categoryEn: "Wealth",
  },
  {
    id: "calc-allocation",
    tab: "allocation",
    url: "/extensions/calculators?tab=allocation",
    iconKey: "PieChart",
    requiredCapability: "finapp.calculators.advanced",
    suggestedTier: "pro",
    titleNl: "Multi-Asset & Benchmark",
    titleEn: "Multi-Asset & Benchmark",
    descriptionNl: "Simuleer cash, obligaties, ETF's & crypto met benchmarks",
    descriptionEn: "Simulate cash, bonds, ETFs & crypto against benchmarks",
    categoryNl: "Vermogen",
    categoryEn: "Wealth",
  },
  {
    id: "calc-mortgage",
    tab: "mortgage",
    url: "/extensions/calculators?tab=mortgage",
    iconKey: "Home",
    requiredCapability: "finapp.calculators.advanced",
    suggestedTier: "pro",
    titleNl: "Hypothecaire lening & Vastgoed",
    titleEn: "Mortgage & Property",
    descriptionNl: "Maandlast, variabele cap, registratierechten & verhuuropleg",
    descriptionEn: "Monthly payment, variable cap, registration & rental cashflow",
    categoryNl: "Vastgoed",
    categoryEn: "Real Estate",
  },
];
