import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { parseBrokerFile } from "./index";

async function createXlsxBuffer(rows: (string | number | Date)[][]): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Transacties");
  for (const row of rows) {
    ws.addRow(row);
  }
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(arrayBuffer);
}

describe("Bolero CSV & XLSX importer", () => {
  it("auto-detects Dutch Bolero CSV and excludes Makelaarsloon and Beurstaks from unitPriceEur", async () => {
    const csv = [
      "Uitvoeringsdatum;Richting;Naam;ISIN;Aantal;Koers;Munt;Wisselkoers;Brutobedrag;Makelaarsloon;Beurstaks;Nettobedrag;Referentie",
      "14/05/2026;Aankoop;KBC Groep NV;BE0003565737;25;70,00;EUR;1,0000;1750,00;7,50;6,13;1763,63;BOL-NL-001",
      "10/11/2026;Verkoop;KBC Groep NV;BE0003565737;10;82,50;EUR;1,0000;825,00;7,50;2,89;814,61;BOL-NL-002",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "bolero-overzicht.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("BOLERO");
    expect(result.needsManualMapping).toBe(false);
    expect(result.transactions).toHaveLength(2);

    const buy = result.transactions[0];
    expect(buy).toMatchObject({
      date: "2026-05-14",
      isin: "BE0003565737",
      instrumentName: "KBC Groep NV",
      assetType: "STOCK",
      type: "BUY",
      quantity: 25,
      // Strictly 70.00 EUR, NOT 1763.63 / 25 = 70.5452
      unitPriceEur: 70,
      feeEur: 7.5,
      tobEur: 6.13,
      externalId: "BOL-NL-001",
    });

    const sell = result.transactions[1];
    expect(sell).toMatchObject({
      date: "2026-11-10",
      type: "SELL",
      quantity: 10,
      unitPriceEur: 82.5,
      feeEur: 7.5,
      tobEur: 2.89,
      externalId: "BOL-NL-002",
    });

    // Statutory Belgian TOB default for STOCK: 0.35% cap €1,600
    expect(result.instruments).toHaveLength(1);
    expect(result.instruments[0]).toMatchObject({
      isin: "BE0003565737",
      assetType: "STOCK",
      tobRate: 0.0035,
      tobCapEur: 1600,
    });
  });

  it("auto-detects Bolero XLSX (French headers) with USD FX conversion and statutory ETF TOB defaults", async () => {
    const buffer = await createXlsxBuffer([
      [
        "Date d'exécution",
        "Sens",
        "Nom",
        "Code ISIN",
        "Quantité",
        "Cours",
        "Devise",
        "Taux de change",
        "Montant brut EUR",
        "Frais de courtage",
        "Taxe boursière",
        "Frais de change",
        "Référence",
      ],
      [
        new Date("2026-03-20T00:00:00Z"),
        "Achat",
        "iShares S&P 500 UCITS ETF Dist",
        "IE0031442068",
        20,
        55.0,
        "USD",
        0.9,
        990.0,
        15.0,
        1.19,
        4.95,
        "BOL-FR-XLSX-1",
      ],
    ]);

    const result = await parseBrokerFile({
      fileName: "bolero-export.xlsx",
      content: buffer,
    });

    expect(result.detectedBroker).toBe("BOLERO");
    expect(result.transactions).toHaveLength(1);

    const tx = result.transactions[0];
    expect(tx).toMatchObject({
      date: "2026-03-20",
      isin: "IE0031442068",
      assetType: "ETF_DIST",
      type: "BUY",
      quantity: 20,
      // 990 / 20 = 49.50 EUR, strictly excluding 15.00 brokerage, 1.19 TOB, 4.95 FX fee
      unitPriceEur: 49.5,
      originalCurrency: "USD",
      originalUnitPrice: 55,
      fxRateToEur: 0.9,
      feeEur: 15,
      tobEur: 1.19,
      fxFeeEur: 4.95,
      externalId: "BOL-FR-XLSX-1",
    });

    // Statutory Belgian TOB default for distributing ETF: 0.12% cap €1,300
    expect(result.instruments[0]).toMatchObject({
      isin: "IE0031442068",
      assetType: "ETF_DIST",
      tobRate: 0.0012,
      tobCapEur: 1300,
    });
  });

  it("auto-detects English Bolero CSV", async () => {
    const csv = [
      "Execution date,Direction,Security,ISIN,Quantity,Execution price,Currency,Brokerage,Stock exchange tax,Reference",
      "2026-07-01,Buy,UCB SA,BE0003739530,5,140.00,EUR,7.50,2.45,BOL-EN-001",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "bolero-en.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("BOLERO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-07-01",
      isin: "BE0003739530",
      type: "BUY",
      quantity: 5,
      unitPriceEur: 140,
      feeEur: 7.5,
      tobEur: 2.45,
      externalId: "BOL-EN-001",
    });
  });

  it("retains non-EUR rows without broker FX rate or gross EUR value for ECB FX backfill", async () => {
    const csv = [
      "Execution date,Direction,Security,ISIN,Quantity,Execution price,Currency,Brokerage,Stock exchange tax,Reference",
      "2026-07-02,Buy,NVIDIA Corp,US67066G1040,10,125.00,USD,15.00,4.00,BOL-USD-NOFX",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "bolero-usd-nofx.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("BOLERO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-07-02",
      isin: "US67066G1040",
      type: "BUY",
      quantity: 10,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: 125,
      fxRateToEur: null,
      externalId: "BOL-USD-NOFX",
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.message).toContain("Pending ECB FX rate for USD on 2026-07-02");
  });
});
