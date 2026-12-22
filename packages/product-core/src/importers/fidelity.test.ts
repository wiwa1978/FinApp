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
});
