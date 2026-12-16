import { describe, expect, it } from "vitest";
import { parseBrokerFile } from "./index";

describe("DEGIRO CSV importer", () => {
  it("auto-detects Dutch DEGIRO CSV, parses BUY/SELL, and excludes fees from unitPriceEur", async () => {
    const csv = [
      "Datum,Tijd,Product,ISIN,Beurs,Uitvoeringsplaats,Aantal,Koers,,Lokale waarde,,Waarde,,Wisselkoers,Transactiekosten en/of kosten van derden,,Totaal,,Order ID",
      "15-03-2025,10:14,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,EAM,XAMS,10,\"120,50\",EUR,\"-1205,00\",EUR,\"-1205,00\",EUR,,\"-3,00\",EUR,\"-1208,00\",EUR,deg-nl-001",
      "20-06-2026,14:22,VANGUARD FTSE ALL-WORLD UCITS ETF,IE00BK5BQT80,EAM,XAMS,-4,\"135,00\",EUR,\"540,00\",EUR,\"540,00\",EUR,,\"-3,00\",EUR,\"537,00\",EUR,deg-nl-002",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "Transactions.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("DEGIRO");
    expect(result.needsManualMapping).toBe(false);
    expect(result.warnings).toHaveLength(0);
    expect(result.transactions).toHaveLength(2);

    const buy = result.transactions[0];
    expect(buy).toMatchObject({
      date: "2025-03-15",
      isin: "IE00BK5BQT80",
      instrumentName: "VANGUARD FTSE ALL-WORLD UCITS ETF",
      type: "BUY",
      quantity: 10,
      unitPriceEur: 120.5,
      originalCurrency: "EUR",
      originalUnitPrice: 120.5,
      fxRateToEur: 1,
      feeEur: 3,
      tobEur: 0,
      externalId: "deg-nl-001",
    });

    const sell = result.transactions[1];
    expect(sell).toMatchObject({
      date: "2026-06-20",
      isin: "IE00BK5BQT80",
      type: "SELL",
      quantity: 4,
      unitPriceEur: 135,
      feeEur: 3,
      externalId: "deg-nl-002",
    });
  });

  it("auto-detects English DEGIRO CSV with USD FX conversion and AutoFX fee excluded from unitPriceEur", async () => {
    const csv = [
      "Date,Time,Product,ISIN,Reference exchange,Venue,Quantity,Price,,Local value,,Value,,Exchange rate,AutoFX Fee,,Transaction and/or third party fees,,Total,,Order ID",
      "10-02-2026,15:35,APPLE INC,US0378331005,NDQ,XNAS,5,220.00,USD,-1100.00,USD,-1000.00,EUR,1.1000,-2.50,EUR,-1.00,EUR,-1003.50,EUR,deg-en-001",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "degiro-en.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("DEGIRO");
    expect(result.transactions).toHaveLength(1);

    const tx = result.transactions[0]!;
    expect(tx.date).toBe("2026-02-10");
    expect(tx.isin).toBe("US0378331005");
    expect(tx.type).toBe("BUY");
    expect(tx.quantity).toBe(5);
    // 1000 EUR / 5 = 200 EUR per share, strictly excluding 1.00 commission and 2.50 AutoFX fee
    expect(tx.unitPriceEur).toBeCloseTo(200, 6);
    expect(tx.originalCurrency).toBe("USD");
    expect(tx.originalUnitPrice).toBe(220);
    expect(tx.fxRateToEur).toBeCloseTo(1 / 1.1, 6);
    expect(tx.feeEur).toBe(1);
    expect(tx.fxFeeEur).toBe(2.5);
    expect(tx.externalId).toBe("deg-en-001");
  });

  it("auto-detects French DEGIRO CSV", async () => {
    const csv = [
      "Date,Heure,Produit,ISIN,Place boursière,Lieu d'exécution,Quantité,Cours,,Montant,,Valeur,,Taux de change,Frais de transaction et/ou de tiers,,Total,,ID de l'ordre",
      "05-07-2026,09:30,LVMH MOET HENNESSY,FR0000121014,EPA,XPAR,2,\"710,25\",EUR,\"-1420,50\",EUR,\"-1420,50\",EUR,,\"-4,90\",EUR,\"-1425,40\",EUR,deg-fr-001",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "degiro-fr.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("DEGIRO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-07-05",
      isin: "FR0000121014",
      instrumentName: "LVMH MOET HENNESSY",
      type: "BUY",
      quantity: 2,
      unitPriceEur: 710.25,
      feeEur: 4.9,
      externalId: "deg-fr-001",
    });
  });

  it("retains non-EUR rows without broker FX rate or EUR value for ECB FX backfill", async () => {
    const csv = [
      "Date,Time,Product,ISIN,Reference exchange,Venue,Quantity,Price,,Local value,,Value,,Exchange rate,Transaction and/or third party fees,,Total,,Order ID",
      "12-03-2026,15:35,APPLE INC,US0378331005,NDQ,XNAS,4,210.00,USD,-840.00,USD,,,,-1.00,EUR,-1.00,EUR,deg-usd-nofx",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "degiro-usd-nofx.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("DEGIRO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-03-12",
      isin: "US0378331005",
      type: "BUY",
      quantity: 4,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: 210,
      fxRateToEur: null,
      externalId: "deg-usd-nofx",
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.message).toContain("Pending ECB FX rate for USD on 2026-03-12");
  });

  it("merges multi-fill DEGIRO partial executions sharing the same Order ID", async () => {
    const csv = [
      "Datum,Tijd,Product,ISIN,Beurs,Uitvoeringsplaats,Aantal,Koers,,Lokale waarde,,Waarde,,Wisselkoers,Transactiekosten en/of kosten van derden,,Totaal,,Order ID",
      "04-04-2025,10:01,ISHARES CORE MSCI WORLD UCITS ETF,IE00B4L5Y983,EAM,XAMS,-96,\"89,61\",EUR,\"8602,56\",EUR,\"8602,56\",EUR,,\"-3,00\",EUR,\"8599,56\",EUR,c0a95353-f674-4688-9014-5c1d47a17422",
      "04-04-2025,10:01,ISHARES CORE MSCI WORLD UCITS ETF,IE00B4L5Y983,EAM,XAMS,-1404,\"89,61\",EUR,\"125812,44\",EUR,\"125812,44\",EUR,,,EUR,\"125812,44\",EUR,c0a95353-f674-4688-9014-5c1d47a17422",
      "04-04-2025,10:01,ISHARES CORE MSCI WORLD UCITS ETF,IE00B4L5Y983,EAM,XAMS,-1000,\"89,61\",EUR,\"89610,00\",EUR,\"89610,00\",EUR,,,EUR,\"89610,00\",EUR,c0a95353-f674-4688-9014-5c1d47a17422",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "Degiro.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("DEGIRO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2025-04-04",
      isin: "IE00B4L5Y983",
      type: "SELL",
      quantity: 2500,
      unitPriceEur: 89.61,
      feeEur: 3,
      externalId: "c0a95353-f674-4688-9014-5c1d47a17422",
    });
  });
});
