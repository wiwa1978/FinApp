import React from "react";
import dynamic from "next/dynamic";
import type { PlatformWebContribution } from "@platform/module-contracts";
import { FinappWorkspace } from "@/features/finapp/components/FinappWorkspace";

const OverviewPage = dynamic(() => import("@/features/finapp/pages/OverviewPage"));
const BeleggingenPage = dynamic(() => import("@/features/finapp/pages/BeleggingenPage"));
const PortfolioPage = dynamic(() => import("@/features/finapp/pages/PortfolioPage"));
const ImportPage = dynamic(() => import("@/features/finapp/pages/ImportPage"));
const BelastingenPage = dynamic(() => import("@/features/finapp/pages/BelastingenPage"));
const SimulerenPage = dynamic(() => import("@/features/finapp/pages/SimulerenPage"));
const AnalysePage = dynamic(() => import("@/features/finapp/pages/AnalysePage"));
const DividendPage = dynamic(() => import("@/features/finapp/pages/DividendPage"));
const MarktenPage = dynamic(() => import("@/features/finapp/pages/MarktenPage"));
const ScreenerPage = dynamic(() => import("@/features/finapp/pages/ScreenerPage"));
const EtfScreenerPage = dynamic(() => import("@/features/finapp/pages/EtfScreenerPage"));
const EtfDiversityPage = dynamic(() => import("@/features/finapp/pages/EtfDiversityPage"));
const ScreenerComparePage = dynamic(() => import("@/features/finapp/pages/ScreenerComparePage"));
const StockDetailPage = dynamic(() => import("@/features/finapp/pages/StockDetailPage"));
const VolglijstPage = dynamic(() => import("@/features/finapp/pages/VolglijstPage"));
const LerenPage = dynamic(() => import("@/features/finapp/pages/LerenPage"));
const SettingsPage = dynamic(() => import("@/features/finapp/pages/SettingsPage"));
const CalculatorsPage = dynamic(() => import("@/features/finapp/pages/CalculatorsPage"));
const BankHomePage = dynamic(() => import("@/features/finapp/pages/BankHomePage"));
const BankTransactionsPage = dynamic(() => import("@/features/finapp/pages/BankTransactionsPage"));
const BankSpendingPage = dynamic(() => import("@/features/finapp/pages/BankSpendingPage"));
const BankBudgetPage = dynamic(() => import("@/features/finapp/pages/BankBudgetPage"));
const BankInsightsPage = dynamic(() => import("@/features/finapp/pages/BankInsightsPage"));

function wrap(Page: React.ComponentType) {
  return React.createElement(FinappWorkspace, null, React.createElement(Page));
}

export const productRouteContributions: readonly PlatformWebContribution[] = [
  {
    id: "finapp-routes",
    home: {
      id: "finapp-home",
      render: () => wrap(OverviewPage),
    },
    routes: [
      { id: "finapp-beleggingen", path: "/extensions/beleggingen", render: () => wrap(BeleggingenPage) },
      { id: "finapp-portfolio", path: "/extensions/portfolio", render: () => wrap(PortfolioPage) },
      { id: "finapp-import", path: "/extensions/import", render: () => wrap(ImportPage) },
      { id: "finapp-belastingen", path: "/extensions/belastingen", render: () => wrap(BelastingenPage) },
      { id: "finapp-simuleren", path: "/extensions/simuleren", render: () => wrap(SimulerenPage) },
      { id: "finapp-analyse", path: "/extensions/analyse", render: () => wrap(AnalysePage) },
      { id: "finapp-dividend", path: "/extensions/dividend", render: () => wrap(DividendPage) },
      { id: "finapp-markten", path: "/extensions/markten", render: () => wrap(MarktenPage) },
      { id: "finapp-screener", path: "/extensions/screener", render: () => wrap(ScreenerPage) },
      { id: "finapp-etf-screener", path: "/extensions/etf-screener", render: () => wrap(EtfScreenerPage) },
      { id: "finapp-etf-diversity", path: "/extensions/etf-screener/diversity", render: () => wrap(EtfDiversityPage) },
      { id: "finapp-screener-compare", path: "/extensions/screener/compare", render: () => wrap(ScreenerComparePage) },
      { id: "finapp-screener-stock", path: "/extensions/screener/stock", render: () => wrap(StockDetailPage) },
      { id: "finapp-volglijst", path: "/extensions/volglijst", render: () => wrap(VolglijstPage) },
      { id: "finapp-leren", path: "/extensions/leren", render: () => wrap(LerenPage) },
      { id: "finapp-settings", path: "/extensions/settings", render: () => wrap(SettingsPage) },
      { id: "finapp-calculators", path: "/extensions/calculators", render: () => wrap(CalculatorsPage) },
      { id: "finapp-bank-home", path: "/extensions/bank/home", render: () => wrap(BankHomePage) },
      { id: "finapp-bank-transactions", path: "/extensions/bank/transactions", render: () => wrap(BankTransactionsPage) },
      { id: "finapp-bank-spending", path: "/extensions/bank/spending", render: () => wrap(BankSpendingPage) },
      { id: "finapp-bank-budget", path: "/extensions/bank/budget", render: () => wrap(BankBudgetPage) },
      { id: "finapp-bank-insights", path: "/extensions/bank/insights", render: () => wrap(BankInsightsPage) },
    ],
  },
];
