import { describe, expect, it } from "vitest";
import { parseBrokerFile } from "./index";

describe("Generic CSV column-mapper fallback", () => {
  const customCsv = [
    "MyDate,MyIsin,Label,Side,Shares,UnitCost,Ccy,FxToEur,BrokerFee,TobTax,FxCost,RefId,Kind",
    "2026-02-15,US0231351067,Amazon.com Inc,BUY,4,200.00,USD,0.91,5.00,2.55,1.82,CUSTOM-1,STOCK",
    "2026-04-01,XF000BTC0010,Bitcoin Spot,BUY,0.5,60000.00,EUR,1,10.00,0,0,CUSTOM-2,CRYPTO",
    "2026-05-10,BE0948500344,Belgian Acc ETF,BUY,10,100.00,EUR,1,7.50,13.20,0,CUSTOM-3,ETF_ACC_BE",
  ].join("\n");

  it("flags unrecognized CSV for manual column mapping and exposes headers & sample rows", async () => {
    const result = await parseBrokerFile({
      fileName: "custom-sheet.csv",
      content: customCsv,
    });

    expect(result.detectedBroker).toBe("GENERIC");
    expect(result.needsManualMapping).toBe(true);
    expect(result.headers).toContain("MyDate");
    expect(result.headers).toContain("MyIsin");
    expect(result.sampleRows).toHaveLength(3);
    expect(result.transactions).toHaveLength(0);
  });

  it("parses transactions with manual column mapping, excludes fees/TOB from unitPriceEur, and sets statutory TOB defaults", async () => {
    const result = await parseBrokerFile({
      fileName: "custom-sheet.csv",
      content: customCsv,
      manualMapping: {
        date: "MyDate",
        isin: "MyIsin",
        instrumentName: "Label",
        type: "Side",
        quantity: "Shares",
        unitPrice: "UnitCost",
        currency: "Ccy",
        fxRate: "FxToEur",
        fee: "BrokerFee",
        tob: "TobTax",
        fxFee: "FxCost",
        externalId: "RefId",
        assetType: "Kind",
      },
    });

    expect(result.detectedBroker).toBe("GENERIC");
    expect(result.needsManualMapping).toBe(false);
    expect(result.warnings).toHaveLength(0);
    expect(result.transactions).toHaveLength(3);

    const amzn = result.transactions[0];
    expect(amzn).toMatchObject({
      date: "2026-02-15",
      isin: "US0231351067",
      instrumentName: "Amazon.com Inc",
      assetType: "STOCK",
      type: "BUY",
      quantity: 4,
      // 200 * 0.91 = 182 EUR strictly excluding 5.00 fee, 2.55 TOB, 1.82 FX fee
      unitPriceEur: 182,
      originalCurrency: "USD",
      originalUnitPrice: 200,
      fxRateToEur: 0.91,
      feeEur: 5,
      tobEur: 2.55,
      fxFeeEur: 1.82,
      externalId: "CUSTOM-1",
    });

    const instrumentsByIsin = new Map(
      result.instruments.map((inst) => [inst.isin, inst])
    );

    expect(instrumentsByIsin.get("US0231351067")).toMatchObject({
      assetType: "STOCK",
      tobRate: 0.0035,
      tobCapEur: 1600,
    });
    expect(instrumentsByIsin.get("XF000BTC0010")).toMatchObject({
      assetType: "CRYPTO",
      tobRate: 0,
      tobCapEur: 0,
    });
    expect(instrumentsByIsin.get("BE0948500344")).toMatchObject({
      assetType: "ETF_ACC_BE",
      tobRate: 0.0132,
      tobCapEur: 4000,
    });
  });

  it("retains non-EUR rows without FX rate for ECB FX backfill", async () => {
    const csvWithoutFx = [
      "MyDate,MyIsin,Label,Side,Shares,UnitCost,Ccy",
      "2026-04-10,US0231351067,Amazon.com Inc,BUY,3,190.00,USD",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "custom-nofx.csv",
      content: csvWithoutFx,
      manualMapping: {
        date: "MyDate",
        isin: "MyIsin",
        instrumentName: "Label",
        type: "Side",
        quantity: "Shares",
        unitPrice: "UnitCost",
        currency: "Ccy",
      },
    });

    expect(result.detectedBroker).toBe("GENERIC");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-04-10",
      isin: "US0231351067",
      type: "BUY",
      quantity: 3,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: 190,
      fxRateToEur: null,
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.message).toContain("Pending ECB FX rate for USD on 2026-04-10");
  });
});
