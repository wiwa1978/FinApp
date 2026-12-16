import ExcelJS from "exceljs";
import { eq, inArray } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import {
  dividends,
  instruments,
  otherWealth,
  transactions,
  watchlistItems,
} from "@product/db";
import { ensureDefaultTaxpayer, listAccounts } from "./portfolioConfig";

export async function generateExcelBackupBuffer(db: PlatformDb, userId: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Kapitas Local (MeerwaardeBelasting)";
  wb.created = new Date();

  // 1. Taxpayers & Accounts
  const accSheet = wb.addWorksheet("Rekeningen");
  accSheet.addRow([
    "Account ID",
    "Naam",
    "Broker",
    "Regime",
    "Houdt TOB in",
    "Eigenaars",
  ]);
  const taxpayers = await ensureDefaultTaxpayer(db, userId);
  const tpIds = taxpayers.map((t) => t.id);
  const tpById = new Map(taxpayers.map((t) => [t.id, t.name]));
  const userAccounts = await listAccounts(db, userId);
  const accountIds = userAccounts.map((a) => a.id);
  for (const acc of userAccounts) {
    accSheet.addRow([
      acc.id,
      acc.name,
      acc.broker,
      acc.defaultTaxRegime,
      acc.withholdsTob ? "Ja" : "Nee",
      acc.ownerships
        .map(
          (o) =>
            `${tpById.get(o.taxpayerId) ?? o.taxpayerId} (${Math.round(o.ownershipShare * 100)}%)`
        )
        .join(", "),
    ]);
  }

  // 2. Instruments
  const instSheet = wb.addWorksheet("Effecten");
  instSheet.addRow([
    "ISIN",
    "Ticker",
    "Naam",
    "Type",
    "Valuta",
    "TOB %",
    "Snapshot 31-12-2025 (EUR)",
    "Huidige koers (EUR)",
  ]);
  for (const inst of await db.select().from(instruments)) {
    instSheet.addRow([
      inst.isin,
      inst.ticker ?? "",
      inst.name,
      inst.assetType,
      inst.currency,
      inst.tobRate * 100,
      inst.snapshotPrice2025Eur ?? "",
      inst.currentPriceEur ?? "",
    ]);
  }

  // 3. Transactions
  const txSheet = wb.addWorksheet("Transacties");
  txSheet.addRow([
    "Datum",
    "Account ID",
    "ISIN",
    "Type",
    "Aantal",
    "Eenheidsprijs (EUR)",
    "Valuta",
    "Brokerkosten (EUR)",
    "TOB (EUR)",
    "FX-kosten (EUR)",
    "Broninhouding (EUR)",
  ]);
  const txRows = accountIds.length > 0
    ? await db.select().from(transactions).where(inArray(transactions.accountId, accountIds))
    : [];
  for (const tx of txRows) {
    txSheet.addRow([
      tx.date,
      tx.accountId,
      tx.isin,
      tx.type,
      tx.quantity,
      tx.unitPriceEur,
      tx.originalCurrency,
      tx.feeEur,
      tx.tobEur,
      tx.fxFeeEur,
      tx.taxWithheldEur ?? "",
    ]);
  }

  // 4. Dividends
  const divSheet = wb.addWorksheet("Dividenden");
  divSheet.addRow([
    "Datum",
    "Account ID",
    "ISIN",
    "Bruto (EUR)",
    "Buitenl. bronbelasting (EUR)",
    "Belgische RV (EUR)",
    "Netto (EUR)",
    "Vrijstelling €833",
  ]);
  const divRows = accountIds.length > 0
    ? await db.select().from(dividends).where(inArray(dividends.accountId, accountIds))
    : [];
  for (const d of divRows) {
    divSheet.addRow([
      d.payDate,
      d.accountId,
      d.isin,
      d.grossEur,
      d.foreignWithholdingEur,
      d.belgianRvEur,
      d.netEur,
      d.isExemptEligible ? "Ja" : "Nee",
    ]);
  }

  // 5. Other Wealth
  const wealthSheet = wb.addWorksheet("Ander Vermogen");
  wealthSheet.addRow([
    "Categorie",
    "Naam",
    "Huidige waarde (EUR)",
    "Totaal gestort (EUR)",
    "Aandeel %",
    "Laatst bijgewerkt",
  ]);
  const wealthRows = tpIds.length > 0
    ? await db.select().from(otherWealth).where(inArray(otherWealth.taxpayerId, tpIds))
    : [];
  for (const w of wealthRows) {
    wealthSheet.addRow([
      w.category,
      w.name,
      w.currentValueEur,
      w.totalContributedEur ?? "",
      Math.round(w.ownershipShare * 100),
      w.updatedAt,
    ]);
  }

  // 6. Watchlist
  const watchSheet = wb.addWorksheet("Volglijst");
  watchSheet.addRow(["ISIN", "Ticker", "Naam", "Toegevoegd op", "Koers bij toevoegen"]);
  for (const w of await db.select().from(watchlistItems).where(eq(watchlistItems.userId, userId))) {
    watchSheet.addRow([
      w.isin,
      w.ticker ?? "",
      w.name,
      w.addedAt,
      w.addedPriceEur ?? "",
    ]);
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
