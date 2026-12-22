import { describe, expect, it } from "vitest";
import { parseBrokerFile } from "./index";

describe("Fidelity US importer", () => {
  it("parses Fidelity Accounts_History CSV with leading metadata and US dates", async () => {
    const csv = [
      "",
      "Brokerage Account Z12345678",
      "Run Date,Account,Action,Symbol,Security Description,Security Type,Quantity,Price ($),Commission ($),Fees ($),Accrued Interest ($),Amount ($),Settlement Date",
      '03/05/2026,"Individual - TOD Z12345678","YOU BOUGHT APPLE INC (AAPL) (Cash)",AAPL,APPLE INC,Cash,10,225.50,0.00,0.00,,-2255.00,03/06/2026',
      '03/18/2026,"Individual - TOD Z12345678","YOU SOLD VANGUARD INDEX FDS S&P 500 ETF (VOO) (Cash)",VOO,VANGUARD INDEX FDS S&P 500 ETF,Cash,-4,510.25,0.00,0.05,,2040.95,03/19/2026',
      '03/20/2026,"Individual - TOD Z12345678","REINVESTMENT VANGUARD INDEX FDS S&P 500 ETF (VOO) (Cash)",VOO,VANGUARD INDEX FDS S&P 500 ETF,Cash,0.125,512.00,0.00,0.00,,-64.00,03/20/2026',
      '03/20/2026,"Individual - TOD Z12345678","DIVIDEND RECEIVED VANGUARD INDEX FDS S&P 500 ETF (VOO) (Cash)",VOO,VANGUARD INDEX FDS S&P 500 ETF,Cash,,,,64.00,,64.00,',
      '03/21/2026,"Individual - TOD Z12345678","ELECTRONIC FUNDS TRANSFER RECEIVED (Cash)",,,,,,0.00,0.00,,5000.00,',
      '"The data and information in this spreadsheet is provided to you solely for your use."',
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "Accounts_History.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("FIDELITY");
    expect(result.needsManualMapping).toBe(false);
    expect(result.transactions).toHaveLength(3);

    expect(result.transactions[0]).toMatchObject({
      date: "2026-03-05",
      isin: "AAPL",
      ticker: "AAPL",
      instrumentName: "APPLE INC",
      assetType: "STOCK",
      type: "BUY",
      quantity: 10,
      originalCurrency: "USD",
      originalUnitPrice: 225.5,
      fxRateToEur: null,
      unitPriceEur: 0,
      tobEur: 0,
    });

    expect(result.transactions[1]).toMatchObject({
      date: "2026-03-18",
      isin: "VOO",
      ticker: "VOO",
      assetType: "ETF_ACC_NON_BE",
      type: "SELL",
      quantity: 4,
      originalCurrency: "USD",
      originalUnitPrice: 510.25,
      fxRateToEur: null,
      tobEur: 0,
    });

    expect(result.transactions[2]).toMatchObject({
      date: "2026-03-20",
      isin: "VOO",
      type: "BUY",
      quantity: 0.125,
      originalCurrency: "USD",
      originalUnitPrice: 512,
    });
  });

  it("handles clean header-first Fidelity CSV with transfer actions", async () => {
    const csv = [
      "Run Date,Action,Symbol,Security Description,Quantity,Price ($),Commission ($),Fees ($),Amount ($),Settlement Date",
      "04/10/2026,TRANSFER OF ASSETS SHARES RECEIVED,MSFT,MICROSOFT CORP,15,420.00,0,0,,04/10/2026",
      "04/11/2026,STOCK SPLIT,MSFT,MICROSOFT CORP,15,0.00,0,0,,04/11/2026",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "fidelity_export.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("FIDELITY");
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]?.type).toBe("TRANSFER_IN");
    expect(result.transactions[0]?.date).toBe("2026-04-10");
    expect(result.transactions[1]?.type).toBe("SPLIT");
  });

  it("parses Fidelity Stock Plan Open Lots CSV (MMM-DD-YYYY)", async () => {
    const csv = [
      "Date acquired,Quantity,Cost basis,Cost basis/share,Value,Gain/loss,Sale availability date,Transfer availability date,Grant date,Share source,Holding period",
      "Nov-30-2026,1.2120,597.33,492.85,554.03,-43.30,-,-,-,DO,Short",
      "Sep-30-2026,13.7735,6357.99,461.61,6296.14,-61.85,-,-,Jul-01-2026,SP,Short",
      ",",
      "The values are displayed in USD",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "View open lots.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("FIDELITY");
    expect(result.needsManualMapping).toBe(false);
    expect(result.warnings).toHaveLength(0);
    expect(result.transactions).toHaveLength(2);
    expect(result.transactions[0]).toMatchObject({
      date: "2026-11-30",
      isin: "FIDELITY-STOCK-PLAN",
      type: "BUY",
      quantity: 1.212,
      originalCurrency: "USD",
      originalUnitPrice: 492.85,
      fxRateToEur: null,
      tobEur: 0,
    });
    expect(result.transactions[1]).toMatchObject({
      date: "2026-09-30",
      type: "BUY",
      quantity: 13.7735,
      originalUnitPrice: 461.61,
    });
  });

  it("parses Fidelity Stock Plan Closed Lots CSV with HTML header and MMM/DD/YYYY dates", async () => {
    const csv = [
      'Date acquired,Quantity,<span style="color: rgb(0, 0, 51); background-color: rgb(255, 255, 255);">Date sold or transferred</span>,Proceeds,Cost basis,Gain/loss,Term',
      "JUN/30/2023,1.0000,OCT/08/2026,531.12,306.49,224.63,LONG",
      "MAR/31/2023,14.0000,SEP/16/2024,6033.83,3632.58,2401.25,LONG",
      ",",
      "The values are displayed in USD",
    ].join("\n");

    const result = await parseBrokerFile({
      fileName: "View closed lots.csv",
      content: csv,
    });

    expect(result.detectedBroker).toBe("FIDELITY");
    expect(result.needsManualMapping).toBe(false);
    expect(result.warnings).toHaveLength(0);
    expect(result.transactions).toHaveLength(4);
    expect(result.transactions[0]).toMatchObject({
      date: "2023-06-30",
      type: "BUY",
      quantity: 1,
      originalCurrency: "USD",
      originalUnitPrice: 306.49,
    });
    expect(result.transactions[1]).toMatchObject({
      date: "2026-10-08",
      type: "SELL",
      quantity: 1,
      originalCurrency: "USD",
      originalUnitPrice: 531.12,
    });
    expect(result.transactions[2]).toMatchObject({
      date: "2023-03-31",
      type: "BUY",
      quantity: 14,
      originalUnitPrice: 259.47,
    });
    expect(result.transactions[3]).toMatchObject({
      date: "2024-09-16",
      type: "SELL",
      quantity: 14,
      originalUnitPrice: 430.987857,
    });
  });
});
