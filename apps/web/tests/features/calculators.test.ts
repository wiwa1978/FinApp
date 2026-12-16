import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CgtCalculator } from "../../src/features/finapp/components/calculators/CgtCalculator";
import { TobBrokerCalculator } from "../../src/features/finapp/components/calculators/TobBrokerCalculator";
import { DividendCalculator } from "../../src/features/finapp/components/calculators/DividendCalculator";
import { CompoundFireCalculator } from "../../src/features/finapp/components/calculators/CompoundFireCalculator";
import { MortgageCalculator } from "../../src/features/finapp/components/calculators/MortgageCalculator";

describe("Belgian investor & mortgage calculators", () => {
  it("renders CgtCalculator with pre-2026 snapshot and 10% CGT output", () => {
    const html = renderToStaticMarkup(createElement(CgtCalculator, { isNl: false }));
    expect(html).toContain("10% Capital Gains Tax Estimator");
    expect(html).toContain("SNAPSHOT_2025");
  });

  it("renders TobBrokerCalculator comparing DEGIRO, Bolero, and Saxo", () => {
    const html = renderToStaticMarkup(createElement(TobBrokerCalculator, { isNl: false }));
    expect(html).toContain("DEGIRO");
    expect(html).toContain("Bolero");
    expect(html).toContain("Saxo");
    expect(html).toContain("Lowest cost");
  });

  it("renders DividendCalculator with Belgian RV and €833 exemption recovery", () => {
    const html = renderToStaticMarkup(createElement(DividendCalculator, { isNl: false }));
    expect(html).toContain("Dividend Withholding");
    expect(html).toContain("€833 cap");
  });

  it("renders CompoundFireCalculator with after-tax net wealth and 4% FIRE", () => {
    const html = renderToStaticMarkup(createElement(CompoundFireCalculator, { isNl: false }));
    expect(html).toContain("After-Tax Compounding");
    expect(html).toContain("4% FIRE withdrawal");
  });

  it("renders MortgageCalculator with Belgian registration presets and payment summary", () => {
    const html = renderToStaticMarkup(createElement(MortgageCalculator, { isNl: false }));
    expect(html).toContain("Property Purchase");
    expect(html).toContain("Monthly payment");
    expect(html).toContain("12.5%");
  });
});
