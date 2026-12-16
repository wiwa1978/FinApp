import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { EtfXraySection } from "../../src/features/finapp/components/analyse/EtfXraySection";
import { TransactionFeesSection } from "../../src/features/finapp/components/analyse/TransactionFeesSection";
import { AppearanceThemePicker } from "../../src/features/finapp/components/settings/AppearanceThemePicker";
import {
  deriveShortSymbol,
  formatCostAmount,
  interpolate,
} from "../../src/features/finapp/components/import/importHelpers";

describe("finapp extracted components and helpers", () => {
  it("renders EtfXraySection with underlying company weights", () => {
    const html = renderToStaticMarkup(
      createElement(EtfXraySection, {
        etfXray: {
          etfCount: 2,
          estimatedCompanyCount: 1500,
          weightedTerPct: 0.2,
          estimatedAnnualTerEur: 40,
          lastUpdatedAt: "2026-06-01",
          missingMetadataIsins: [],
          topUnderlyingCompanies: [
            {
              name: "Apple Inc.",
              symbol: "AAPL",
              totalWeightPct: 4.5,
              sources: ["IWDA"],
              contributions: [{ source: "IWDA", weightPct: 4.5 }],
            },
          ],
        },
        isNl: false,
        cardClass: "card",
        fmtEur: (n) => `€${n.toFixed(2)}`,
      })
    );

    expect(html).toContain("ETF X-ray");
    expect(html).toContain("Apple Inc.");
    expect(html).toContain("AAPL");
    expect(html).toContain("4,50%");
  });

  it("renders TransactionFeesSection with active/sold filter cards and rows", () => {
    const html = renderToStaticMarkup(
      createElement(TransactionFeesSection, {
        fees: {
          totalBrokerFeesEur: 12,
          totalTobEur: 8,
          totalFxFeesEur: 0,
          totalAllFeesEur: 20,
          feesPctOfInvested: 0.2,
          activeFeesEur: 20,
          soldFeesEur: 0,
          activeTransactionCount: 2,
          soldTransactionCount: 0,
          totalTransactionCount: 2,
          perInstrument: [],
        },
        feeFilter: "all",
        setFeeFilter: vi.fn(),
        filteredFeeRows: [
          {
            key: "IE00B4L5Y983::DEGIRO::ACTIVE",
            isin: "IE00B4L5Y983",
            name: "iShares Core MSCI World",
            ticker: "IWDA",
            broker: "DEGIRO",
            isActive: true,
            investedEur: 10000,
            feesEur: 20,
            feePct: 0.2,
            transactionCount: 2,
          },
        ],
        expandedFeeKeys: {},
        toggleFeeRow: vi.fn(),
        isNl: false,
        cardClass: "card",
        fmtEur: (n) => `€${n.toFixed(2)}`,
      })
    );

    expect(html).toContain("Transaction fees");
    expect(html).toContain("iShares Core MSCI World");
    expect(html).toContain("€20.00");
  });

  it("renders AppearanceThemePicker with light/dark/system controls", () => {
    const html = renderToStaticMarkup(
      createElement(AppearanceThemePicker, {
        isNl: false,
        theme: "dark",
        resolvedTheme: "dark",
        colorTheme: "anthropic",
        setTheme: vi.fn(),
        setColorTheme: vi.fn(),
        labels: {
          themeLabel: "Theme",
          themeLight: "Light",
          themeDark: "Dark",
          themeSystem: "System",
        },
      })
    );

    expect(html).toContain("Color theme");
    expect(html).toContain("Light");
    expect(html).toContain("Dark");
    expect(html).toContain("System");
    expect(html).toContain("Anthropic");
  });

  it("handles importHelpers pure formatting and symbol derivation", () => {
    expect(deriveShortSymbol("iShares Core MSCI World (IWDA)", "IE00B4L5Y983")).toBe(
      "IWDA"
    );
    expect(deriveShortSymbol("Apple", "US0378331005")).toBe("APPLE");
    expect(formatCostAmount(0, "en")).toBe("—");
    expect(formatCostAmount(12.5, "nl")).toBe("12,50 €");
    expect(interpolate("Imported {count} rows", { count: 5 })).toBe(
      "Imported 5 rows"
    );
  });
});
