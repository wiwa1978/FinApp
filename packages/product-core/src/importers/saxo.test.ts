import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { parseBrokerFile } from "./index";

async function createMultiSheetXlsxBuffer(
  sheets: Record<string, (string | number | Date)[][]>
): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = wb.addWorksheet(name);
    for (const row of rows) {
      ws.addRow(row);
    }
  }
  const arrayBuffer = await wb.xlsx.writeBuffer();
  return new Uint8Array(arrayBuffer);
}

describe("Saxo Bank CSV importer", () => {
  it("auto-detects English Saxo Bank CSV, converts USD via Conversion Rate, and excludes commission/TOB/FX fees", async () => {
    const csv = [
      "Trade Date,Instrument,ISIN,Buy/Sell,Amount,Price,Currency,Conversion Rate,Commission,TOB,FX Fee,Trade ID",
      "12-Jan-2026,Microsoft Corp.,US5949181045,Buy,10,400.00,USD,0.9200,-4.50,-12.88,-9.20,SAXO-EN-1001",
      "2026-08-14,iShares Core MSCI World UCITS ETF,IE00B4L5Y983,Sell,5,95.50,EUR,1.0000,-2.00,-0.57,0.00,SAXO-EN-1002",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "saxo-trades-en.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.needsManualMapping).toBe(false);
    expect(result.transactions).toHaveLength(2);

    const buy = result.transactions[0]!;
    expect(buy).toMatchObject({
      date: "2026-01-12",
      isin: "US5949181045",
      instrumentName: "Microsoft Corp.",
      assetType: "STOCK",
      type: "BUY",
      quantity: 10,
      originalCurrency: "USD",
      originalUnitPrice: 400,
      fxRateToEur: 0.92,
      feeEur: 4.5,
      tobEur: 12.88,
      fxFeeEur: 9.2,
      externalId: "SAXO-EN-1001",
    });
    // 400 * 0.92 = 368 EUR, strictly excluding commission, TOB, FX fee
    expect(buy.unitPriceEur).toBeCloseTo(368, 6);

    const sell = result.transactions[1];
    expect(sell).toMatchObject({
      date: "2026-08-14",
      isin: "IE00B4L5Y983",
      assetType: "ETF_ACC_NON_BE",
      type: "SELL",
      quantity: 5,
      unitPriceEur: 95.5,
      feeEur: 2,
      tobEur: 0.57,
      externalId: "SAXO-EN-1002",
    });
  });

  it("auto-detects Dutch Saxo Bank CSV with semicolon delimiter and European decimals", async () => {
    const csv = [
      "Transactiedatum;Instrument;ISIN;Koop/Verkoop;Aantal;Koers;Valuta;Wisselkoers;Commissie;Beurstaks;Transactienummer",
      "18/04/2026;ASML Holding NV;NL0010273215;Koop;3;820,40;EUR;1,0000;-2,50;-8,61;SAXO-NL-2001",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "saxo-nl.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-04-18",
      isin: "NL0010273215",
      type: "BUY",
      quantity: 3,
      unitPriceEur: 820.4,
      feeEur: 2.5,
      tobEur: 8.61,
      externalId: "SAXO-NL-2001",
    });
  });

  it("auto-detects French Saxo Bank CSV and ignores non-trade rows cleanly", async () => {
    const csv = [
      "Date de transaction;Instrument;Code ISIN;Achat/Vente;Quantité;Cours;Devise;Taux de conversion;Frais;Taxe boursière;ID de transaction",
      "03/09/2026;TotalEnergies SE;FR0000120271;Vente;20;62,50;EUR;1,0000;-2,00;-4,38;SAXO-FR-3001",
      "05/09/2026;TotalEnergies SE;FR0000120271;Dividende;20;0,79;EUR;1,0000;0,00;0,00;SAXO-FR-DIV1",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "saxo-fr.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-09-03",
      isin: "FR0000120271",
      type: "SELL",
      quantity: 20,
      unitPriceEur: 62.5,
      feeEur: 2,
      tobEur: 4.38,
      externalId: "SAXO-FR-3001",
    });
    expect(result.warnings).toHaveLength(1);
  });

  it("retains non-EUR rows without broker FX rate or gross EUR value for ECB FX backfill", async () => {
    const csv = [
      "Trade Date,Instrument,ISIN,Buy/Sell,Amount,Price,Currency,Conversion Rate,Commission,TOB,FX Fee,Trade ID",
      "18-Mar-2026,Microsoft Corp.,US5949181045,Buy,5,410.00,USD,,-4.50,-6.50,0.00,SAXO-NOFX-1",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "saxo-nofx.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-03-18",
      isin: "US5949181045",
      type: "BUY",
      quantity: 5,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: 410,
      fxRateToEur: null,
      externalId: "SAXO-NOFX-1",
    });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.message).toContain("Pending ECB FX rate for USD on 2026-03-18");
  });
});

describe("Saxo Bank multi-sheet XLSX importer", () => {
  it("auto-detects multi-sheet Dutch Saxo XLSX export and parses EUR BUY and SELL trades with Bookings fee/TOB breakdown", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Gebruikersnaam",
          "Transactiedatum",
          "Valutadatum",
          "Rekening-ID",
          "Transactie-ID",
          "Corporate action-Id",
          "Transactietype",
          "Acties",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Conversion cost",
          "Totale kosten",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
          "Type",
        ],
        [
          "1000001",
          new Date("2024-12-02T00:00:00Z"),
          new Date("2024-12-04T00:00:00Z"),
          "98900/1000000EUR",
          "6088676256",
          "",
          "Transactie",
          "Koop 29 @ 106.20 EUR",
          -3093.04,
          "EUR",
          1,
          0,
          -13.24,
          "Brederode SA",
          "LU1068091351",
          "EUR",
          "Stock",
        ],
        [
          "1000001",
          new Date("2022-01-03T00:00:00Z"),
          new Date("2022-01-05T00:00:00Z"),
          "98900/1000000EUR",
          "5089264125",
          "",
          "Transactie",
          "Verkoop -100 @ 13.14 EUR",
          1299.65,
          "EUR",
          1,
          0,
          -14.35,
          "Engie SA",
          "FR0010208488",
          "EUR",
          "Stock",
        ],
      ],
      _Transacties: [
        [
          "Rekening-ID",
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade execution date",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Verhandelde waarde",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
          "Type",
        ],
        [
          "98900/1000000EUR",
          "6088676256",
          "",
          "Koop 29 @ 106.20 EUR",
          new Date("2024-12-02T00:00:00Z"),
          new Date("2024-12-02T10:15:00Z"),
          "Gekocht",
          29,
          106.2,
          -3079.8,
          "Brederode SA",
          "LU1068091351",
          "EUR",
          "Stock",
        ],
        [
          "98900/1000000EUR",
          "5089264125",
          "",
          "Verkoop -100 @ 13.14 EUR",
          new Date("2022-01-03T00:00:00Z"),
          new Date("2022-01-03T11:30:00Z"),
          "Verkocht",
          -100,
          13.14,
          1314,
          "Engie SA",
          "FR0010208488",
          "EUR",
          "Stock",
        ],
      ],
      Bookings: [
        [
          "Rekening-ID",
          "Transactie-ID",
          "Amount Type",
          "Boekingsbedrag",
          "Conversion cost",
          "Omrekeningskoers",
        ],
        ["98900/1000000EUR", "6088676256", "Commissie", -2.46, 0, 1],
        ["98900/1000000EUR", "6088676256", "Aandeelbedrag", -3079.8, 0, 1],
        ["98900/1000000EUR", "6088676256", "Beurstaks 0.35%", -10.78, 0, 1],
        ["98900/1000000EUR", "5089264125", "Commissie", -9.75, 0, 1],
        ["98900/1000000EUR", "5089264125", "Aandeelbedrag", 1314, 0, 1],
        ["98900/1000000EUR", "5089264125", "Beurstaks 0.35%", -4.6, 0, 1],
      ],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo.xlsx",
      content: buffer,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.needsManualMapping).toBe(false);
    expect(result.transactions).toHaveLength(2);

    expect(result.transactions[0]).toMatchObject({
      date: "2024-12-02",
      isin: "LU1068091351",
      instrumentName: "Brederode SA",
      assetType: "STOCK",
      type: "BUY",
      quantity: 29,
      unitPriceEur: 106.2,
      originalCurrency: "EUR",
      originalUnitPrice: 106.2,
      fxRateToEur: 1,
      feeEur: 2.46,
      tobEur: 10.78,
      fxFeeEur: 0,
      externalId: "6088676256",
    });

    expect(result.transactions[1]).toMatchObject({
      date: "2022-01-03",
      isin: "FR0010208488",
      instrumentName: "Engie SA",
      assetType: "STOCK",
      type: "SELL",
      quantity: 100,
      unitPriceEur: 13.14,
      originalCurrency: "EUR",
      originalUnitPrice: 13.14,
      fxRateToEur: 1,
      feeEur: 9.75,
      tobEur: 4.6,
      fxFeeEur: 0,
      externalId: "5089264125",
    });
  });

  it("skips corporate action trade legs (splits, reverse splits, conversions) and cash movements", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Corporate action-Id",
          "Transactietype",
          "Acties",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Conversion cost",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2026-10-20T00:00:00Z"),
          "",
          "9619469",
          "Corporate action",
          "Cashdividend",
          22.37,
          "EUR",
          1,
          0,
          "ASML Holding NV",
          "NL0010273215",
          "EUR",
        ],
        [
          new Date("2022-07-25T00:00:00Z"),
          "5295137168",
          "",
          "Transactie",
          "Koop 10 @ 524.00 EUR",
          -5273.09,
          "EUR",
          1,
          0,
          "ASML Holding NV",
          "NL0010273215",
          "EUR",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "6830143376",
          "9469789",
          "Omgekeerde aandelensplitsing",
          new Date("2026-08-14T00:00:00Z"),
          "Verkocht",
          -698,
          42.018704,
          "Beyond Meat Inc.",
          "US08862E3071",
          "USD",
        ],
        [
          "6830154299",
          "9469789",
          "Omgekeerde aandelensplitsing",
          new Date("2026-08-14T00:00:00Z"),
          "Gekocht",
          23,
          1260.561112,
          "Beyond Meat Inc.",
          "US08862E3071",
          "USD",
        ],
        [
          "5295137168",
          "",
          "Koop 10 @ 524.00 EUR",
          new Date("2022-07-25T00:00:00Z"),
          "Gekocht",
          10,
          524,
          "ASML Holding NV",
          "NL0010273215",
          "EUR",
        ],
      ],
      Bookings: [
        [
          "Transactie-ID",
          "Amount Type",
          "Boekingsbedrag",
          "Conversion cost",
          "Omrekeningskoers",
        ],
        ["5295137168", "Commissie", -14.75, 0, 1],
        ["5295137168", "Beurstaks 0.35%", -18.34, 0, 1],
      ],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo.xlsx",
      content: buffer,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2022-07-25",
      isin: "NL0010273215",
      type: "BUY",
      quantity: 10,
      unitPriceEur: 524,
      feeEur: 14.75,
      tobEur: 18.34,
      externalId: "5295137168",
    });
    expect(result.warnings).toHaveLength(2);
    expect(result.warnings[0]?.message).toContain("corporate action");
  });

  it("converts non-EUR trades using Transacties Omrekeningskoers and separates TOB, FX fee, and extra exchange/stamp fees", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Corporate action-Id",
          "Transactietype",
          "Acties",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Conversion cost",
          "Totale kosten",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2025-02-10T00:00:00Z"),
          "6159311805",
          "",
          "Transactie",
          "Verkoop -20 @ 105.10 HKD",
          257.79,
          "EUR",
          0.124093,
          -0.64,
          -3.71,
          "Alibaba Group Holding Ltd",
          "KYG017191142",
          "HKD",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "6159311805",
          "",
          "Verkoop -20 @ 105.10 HKD",
          new Date("2025-02-10T00:00:00Z"),
          "Verkocht",
          -20,
          105.1,
          "Alibaba Group Holding Ltd",
          "KYG017191142",
          "HKD",
        ],
      ],
      Bookings: [
        [
          "Transactie-ID",
          "Amount Type",
          "Boekingsbedrag",
          "Conversion cost",
          "Omrekeningskoers",
        ],
        ["6159311805", "Overdrachtsbelasting Hong Kong", -0.26, 0, 0.124093],
        ["6159311805", "Commissie", -1.86, 0.01, 0.124093],
        ["6159311805", "Aandeelbedrag", 260.84, -0.66, 0.124093],
        ["6159311805", "Beurskosten", -0.02, 0, 0.124093],
        ["6159311805", "Beurstaks 0.35%", -0.91, 0.01, 0.124093],
      ],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo.xlsx",
      content: buffer,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(1);
    const tx = result.transactions[0]!;
    expect(tx).toMatchObject({
      date: "2025-02-10",
      isin: "KYG017191142",
      instrumentName: "Alibaba Group Holding Ltd",
      type: "SELL",
      quantity: 20,
      originalCurrency: "HKD",
      originalUnitPrice: 105.1,
      fxRateToEur: 0.124093,
      // 1.86 Commissie + 0.02 Beurskosten + 0.26 Overdrachtsbelasting Hong Kong = 2.14
      feeEur: 2.14,
      tobEur: 0.91,
      fxFeeEur: 0.64,
      externalId: "6159311805",
    });
    // 105.1 * 0.124093 = 13.0421743 -> 13.042174
    expect(tx.unitPriceEur).toBeCloseTo(13.042174, 6);
  });

  it("parses Transfer in rows and flags non-EUR transfers with placeholder Omrekeningskoers=1 and Boekingsbedrag=0 for ECB FX backfill", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Corporate action-Id",
          "Transactietype",
          "Acties",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Conversion cost",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2021-07-12T00:00:00Z"),
          "2072134317",
          "",
          "Transactie",
          "Transfer in 100 @ 15.15 EUR",
          0,
          "EUR",
          1,
          0,
          "Engie SA",
          "FR0010208488",
          "EUR",
        ],
        [
          new Date("2021-07-12T00:00:00Z"),
          "2072172921",
          "",
          "Transactie",
          "Transfer in 103 @ 90.34 USD",
          0,
          "EUR",
          1,
          0,
          "Beyond Meat Inc.",
          "US08862E3071",
          "USD",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "2072134317",
          "",
          "Transfer in 100 @ 15.15 EUR",
          new Date("2021-07-12T00:00:00Z"),
          "Transfer in",
          100,
          15.1525,
          "Engie SA",
          "FR0010208488",
          "EUR",
        ],
        [
          "2072172921",
          "",
          "Transfer in 103 @ 90.34 USD",
          new Date("2021-07-12T00:00:00Z"),
          "Transfer in",
          103,
          90.3384,
          "Beyond Meat Inc.",
          "US08862E3071",
          "USD",
        ],
      ],
      Bookings: [
        [
          "Transactie-ID",
          "Amount Type",
          "Boekingsbedrag",
          "Conversion cost",
          "Omrekeningskoers",
        ],
      ],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo.xlsx",
      content: buffer,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(2);

    expect(result.transactions[0]).toMatchObject({
      date: "2021-07-12",
      isin: "FR0010208488",
      type: "TRANSFER_IN",
      quantity: 100,
      unitPriceEur: 15.1525,
      originalCurrency: "EUR",
      originalUnitPrice: 15.1525,
      fxRateToEur: 1,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      externalId: "2072134317",
    });

    expect(result.transactions[1]).toMatchObject({
      date: "2021-07-12",
      isin: "US08862E3071",
      type: "TRANSFER_IN",
      quantity: 103,
      unitPriceEur: 0,
      originalCurrency: "USD",
      originalUnitPrice: 90.3384,
      fxRateToEur: null,
      feeEur: 0,
      tobEur: 0,
      fxFeeEur: 0,
      externalId: "2072172921",
    });

    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]?.message).toContain(
      "Pending ECB FX rate for USD on 2021-07-12"
    );
  });

  it("loads Saxo Open XML workbooks with x:-prefixed XML tags and leading-slash .rels targets", async () => {
    const rawBuffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Corporate action-Id",
          "Transactietype",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Conversion cost",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2024-12-02T00:00:00Z"),
          "6088445690",
          "",
          "Transactie",
          -3943.88,
          "EUR",
          1,
          0,
          "Ackermans & Van Haaren NV",
          "BE0003764785",
          "EUR",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "6088445690",
          "",
          "Koop 21 @ 187.00 EUR",
          new Date("2024-12-02T00:00:00Z"),
          "Gekocht",
          21,
          187,
          "Ackermans & Van Haaren NV",
          "BE0003764785",
          "EUR",
        ],
      ],
      Bookings: [
        [
          "Transactie-ID",
          "Amount Type",
          "Boekingsbedrag",
          "Conversion cost",
          "Omrekeningskoers",
        ],
        ["6088445690", "Commissie", -3.14, 0, 1],
        ["6088445690", "Beurstaks 0.35%", -13.74, 0, 1],
      ],
    });

    // Rewrite workbook XML and .rels to match Saxo's .NET Open XML SDK output
    const zip = await JSZip.loadAsync(rawBuffer);
    const wbXml = await zip.file("xl/workbook.xml")!.async("string");
    zip.file(
      "xl/workbook.xml",
      wbXml
        .replace(
          'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',
          'xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
        )
        .replace(/<(\/?)([a-zA-Z][\w-]*)(\s|>|\/)/g, "<$1x:$2$3")
    );
    const rootRels = await zip.file("_rels/.rels")!.async("string");
    zip.file("_rels/.rels", rootRels.replace('Target="xl/', 'Target="/xl/'));
    const appXml = await zip.file("docProps/app.xml")!.async("string");
    zip.file(
      "docProps/app.xml",
      appXml
        .replace(
          'xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"',
          'xmlns:ap="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"'
        )
        .replace(/<(\/?)(Properties|Application|DocSecurity|ScaleCrop|Company|Manager)(\s|>|\/)/g, "<$1ap:$2$3")
    );
    const saxoFormattedBuffer = await zip.generateAsync({ type: "uint8array" });

    const result = await parseBrokerFile({
      fileName: "Saxo.xlsx",
      content: saxoFormattedBuffer,
    });

    expect(result.detectedBroker).toBe("SAXO");
    expect(result.transactions).toHaveLength(1);
    expect(result.transactions[0]).toMatchObject({
      date: "2024-12-02",
      isin: "BE0003764785",
      instrumentName: "Ackermans & Van Haaren NV",
      type: "BUY",
      quantity: 21,
      unitPriceEur: 187,
      feeEur: 3.14,
      tobEur: 13.74,
      externalId: "6088445690",
    });
  });

  it("maps Saxo Instrumentsymbool to clean tickers and applies paired split/conversion adjustments to earlier lots", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Omrekeningskoers",
          "Conversion cost",
          "Instrument",
          "Instrumentsymbool",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2022-06-06T00:00:00Z"),
          "",
          "8895337",
          "Aandelensplitsing",
          1,
          0,
          "Amazon.com Inc.",
          "AMZN:xnas",
          "US0231351067",
          "USD",
        ],
        [
          new Date("2021-09-03T00:00:00Z"),
          "",
          "8798190",
          "Conversie",
          1,
          0,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          new Date("2022-11-29T00:00:00Z"),
          "5413707132",
          "",
          "Koop 24 @ 311.89 USD",
          0.97274,
          -36.5,
          "Berkshire Hathaway Inc. B",
          "BRKb:xnys",
          "US0846707026",
          "USD",
        ],
        [
          new Date("2022-04-08T00:00:00Z"),
          "5196817243",
          "",
          "Koop 500 @ 102.80 HKD",
          0.117948,
          -27.45,
          "Alibaba Group Holding Ltd",
          "09988:xhkg",
          "KYG017191142",
          "HKD",
        ],
        [
          new Date("2021-07-12T00:00:00Z"),
          "2072657641",
          "",
          "Transfer in 2 @ 771.55 USD",
          1,
          0,
          "Amazon.com Inc.",
          "AMZN:xnas",
          "US0231351067",
          "USD",
        ],
        [
          new Date("2021-07-12T00:00:00Z"),
          "2072529269",
          "",
          "Transfer in 15 @ 86.96 USD",
          1,
          0,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrumentsymbool",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "5413707132",
          "",
          "Koop 24 @ 311.89 USD",
          new Date("2022-11-29T00:00:00Z"),
          "Gekocht",
          24,
          311.89,
          "Berkshire Hathaway Inc. B",
          "BRKb:xnys",
          "US0846707026",
          "USD",
        ],
        [
          "5250123788",
          "8895337",
          "Aandelensplitsing",
          new Date("2022-06-06T00:00:00Z"),
          "Verkocht",
          -2,
          771.5544,
          "Amazon.com Inc.",
          "AMZN:xnas",
          "US0231351067",
          "USD",
        ],
        [
          "5250170167",
          "8895337",
          "Aandelensplitsing",
          new Date("2022-06-06T00:00:00Z"),
          "Gekocht",
          40,
          38.57772,
          "Amazon.com Inc.",
          "AMZN:xnas",
          "US0231351067",
          "USD",
        ],
        [
          "5196817243",
          "",
          "Koop 500 @ 102.80 HKD",
          new Date("2022-04-08T00:00:00Z"),
          "Gekocht",
          500,
          102.8,
          "Alibaba Group Holding Ltd",
          "09988:xhkg",
          "KYG017191142",
          "HKD",
        ],
        [
          "2112868797",
          "8798190",
          "Conversie",
          new Date("2021-09-03T00:00:00Z"),
          "Verkocht",
          -15,
          86.96,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2112868798",
          "8798190",
          "Conversie",
          new Date("2021-09-03T00:00:00Z"),
          "Gekocht",
          120,
          84.4599,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2112378494",
          "8798190",
          "Conversie",
          new Date("2021-09-02T00:00:00Z"),
          "Verkocht",
          -15,
          86.96,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2112378495",
          "8798190",
          "Conversie",
          new Date("2021-09-02T00:00:00Z"),
          "Gekocht",
          120,
          84.4599,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2112414454",
          "8798190",
          "Conversie",
          new Date("2021-09-02T00:00:00Z"),
          "Gekocht",
          15,
          86.96,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2112414455",
          "8798190",
          "Conversie",
          new Date("2021-09-02T00:00:00Z"),
          "Verkocht",
          -120,
          84.4599,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2072657641",
          "",
          "Transfer in 2 @ 771.55 USD",
          new Date("2021-07-12T00:00:00Z"),
          "Transfer in",
          2,
          771.5544,
          "Amazon.com Inc.",
          "AMZN:xnas",
          "US0231351067",
          "USD",
        ],
        [
          "2072529269",
          "",
          "Transfer in 15 @ 86.96 USD",
          new Date("2021-07-12T00:00:00Z"),
          "Transfer in",
          15,
          86.96,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
      ],
      Bookings: [],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo2.xlsx",
      content: buffer,
    });

    expect(result.transactions).toHaveLength(4);
    const brk = result.transactions.find((t) => t.isin === "US0846707026");
    expect(brk?.ticker).toBe("BRK-B");

    const babaHk = result.transactions.find((t) => t.isin === "KYG017191142");
    expect(babaHk?.ticker).toBe("9988.HK");

    const amzn = result.transactions.find((t) => t.isin === "US0231351067");
    expect(amzn?.ticker).toBe("AMZN");
    expect(amzn?.quantity).toBe(40);
    expect(amzn?.originalUnitPrice).toBeCloseTo(38.57772, 5);

    const babaAdr = result.transactions.find((t) => t.isin === "US01609W1027");
    expect(babaAdr?.ticker).toBe("BABA");
    expect(babaAdr?.quantity).toBe(120);
    expect(babaAdr?.originalUnitPrice).toBeCloseTo(10.87, 4);
  });

  it("computes cashBalanceEur from Transacties Boekingsbedrag rows", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Transactietype",
          "Acties",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2026-12-09T00:00:00Z"),
          "",
          "Storting/opname",
          "Storting",
          50000,
          "EUR",
          1,
          "",
          "",
          "EUR",
        ],
        [
          new Date("2024-12-02T00:00:00Z"),
          "6088676256",
          "Transactie",
          "Koop 29 @ 106.20 EUR",
          -3093.04,
          "EUR",
          1,
          "Brederode SA",
          "LU1068091351",
          "EUR",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "6088676256",
          new Date("2024-12-02T00:00:00Z"),
          "Gekocht",
          29,
          106.2,
          "Brederode SA",
          "LU1068091351",
          "EUR",
        ],
      ],
      Bookings: [],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo2.xlsx",
      content: buffer,
    });

    expect(result.cashBalanceEur).toBeCloseTo(46906.96, 2);
  });

  it("auto-matches cross-ISIN ADR-to-ordinary conversions when target ISIN has matching orphan sell deficit", async () => {
    const buffer = await createMultiSheetXlsxBuffer({
      Transacties: [
        [
          "Transactiedatum",
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Boekingsbedrag",
          "Valuta",
          "Omrekeningskoers",
          "Instrument",
          "Instrumentsymbool",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          new Date("2024-10-21T00:00:00Z"),
          "6047308196",
          "",
          "Verkoop -620 @ 100.30 HKD",
          7300,
          "EUR",
          0.118145,
          "Alibaba Group Holding Ltd",
          "09988:xhkg",
          "KYG017191142",
          "HKD",
        ],
        [
          new Date("2022-04-08T00:00:00Z"),
          "5196817243",
          "",
          "Koop 500 @ 102.80 HKD",
          -6125.06,
          "EUR",
          0.117948,
          "Alibaba Group Holding Ltd",
          "09988:xhkg",
          "KYG017191142",
          "HKD",
        ],
      ],
      _Transacties: [
        [
          "Transactie-ID",
          "Corporate action-Id",
          "Acties",
          "Aangepaste transactiedatum",
          "Trade\u00A0Event\u00A0Type",
          "Traded\u00A0Quantity",
          "Prijs",
          "Instrument",
          "Instrumentsymbool",
          "Instrument ISIN",
          "Instrumentvaluta",
        ],
        [
          "6047308196",
          "",
          "Verkoop -620 @ 100.30 HKD",
          new Date("2024-10-21T00:00:00Z"),
          "Verkocht",
          -620,
          100.3,
          "Alibaba Group Holding Ltd",
          "09988:xhkg",
          "KYG017191142",
          "HKD",
        ],
        [
          "5196817243",
          "",
          "Koop 500 @ 102.80 HKD",
          new Date("2022-04-08T00:00:00Z"),
          "Gekocht",
          500,
          102.8,
          "Alibaba Group Holding Ltd",
          "09988:xhkg",
          "KYG017191142",
          "HKD",
        ],
        [
          "2112868797",
          "8798190",
          "Conversie",
          new Date("2021-09-03T00:00:00Z"),
          "Verkocht",
          -15,
          86.96,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2112868798",
          "8798190",
          "Conversie",
          new Date("2021-09-03T00:00:00Z"),
          "Gekocht",
          120,
          84.4599,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
        [
          "2072529269",
          "",
          "Transfer in 15 @ 86.96 USD",
          new Date("2021-07-12T00:00:00Z"),
          "Transfer in",
          15,
          86.96,
          "Alibaba Group Holding Ltd - ADR",
          "BABA:xnys",
          "US01609W1027",
          "USD",
        ],
      ],
      Bookings: [],
    });

    const result = await parseBrokerFile({
      fileName: "Saxo2.xlsx",
      content: buffer,
    });

    const adrOut = result.transactions.find(
      (t) => t.isin === "US01609W1027" && t.type === "TRANSFER_OUT"
    );
    const hkIn = result.transactions.find(
      (t) => t.isin === "KYG017191142" && t.type === "TRANSFER_IN"
    );
    expect(adrOut?.quantity).toBe(120);
    expect(hkIn?.quantity).toBe(120);
  });
});
