export type CalculatorPluginId =
  | "calc-cgt"
  | "calc-tob"
  | "calc-dividend"
  | "calc-fire"
  | "calc-mortgage";

export type CalculatorTabId = "cgt" | "tob" | "dividend" | "fire" | "mortgage";

export type PlanTierHint = "bronze" | "silver" | "gold";

export interface MarketplacePluginDefinition {
  id: CalculatorPluginId;
  tab: CalculatorTabId;
  url: string;
  iconKey: "Calculator" | "Landmark" | "Coins" | "TrendingUp" | "Home";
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
    suggestedTier: "bronze",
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
    suggestedTier: "bronze",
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
    suggestedTier: "silver",
    titleNl: "Dividend RV & Recuperatie",
    titleEn: "Dividend RV & Recovery",
    descriptionNl: "Bronbelasting, 30% RV en €833 vrijstelling berekenen",
    descriptionEn: "Withholding tax, 30% RV & €833 exemption recovery",
    categoryNl: "Fiscaal",
    categoryEn: "Tax",
  },
  {
    id: "calc-fire",
    tab: "fire",
    url: "/extensions/calculators?tab=fire",
    iconKey: "TrendingUp",
    requiredCapability: "finapp.calculators.advanced",
    suggestedTier: "gold",
    titleNl: "Samengestelde groei & FIRE",
    titleEn: "Compounding & FIRE",
    descriptionNl: "Projectie na TER, TOB en 10% meerwaardebelasting",
    descriptionEn: "Projection after TER, TOB & 10% capital gains tax",
    categoryNl: "Vermogen",
    categoryEn: "Wealth",
  },
  {
    id: "calc-mortgage",
    tab: "mortgage",
    url: "/extensions/calculators?tab=mortgage",
    iconKey: "Home",
    requiredCapability: "finapp.calculators.advanced",
    suggestedTier: "gold",
    titleNl: "Hypothecaire lening & Vastgoed",
    titleEn: "Mortgage & Property",
    descriptionNl: "Maandlast, variabele cap, registratierechten & verhuuropleg",
    descriptionEn: "Monthly payment, variable cap, registration & rental cashflow",
    categoryNl: "Vastgoed",
    categoryEn: "Real Estate",
  },
];
