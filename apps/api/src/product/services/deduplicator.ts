import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import { accounts, instruments, transactions } from "@product/db";
import { TOB_DEFAULTS, type TransactionType } from "@product/contracts";
import type { InstrumentPreviewDefault, ParsedTransaction } from "@product/core";

export interface ExistingTransactionKey {
  accountId: string;
  date: string;
  isin: string;
  type: TransactionType;
  quantity: number;
  unitPriceEur: number;
  externalId: string | null;
}

export type DuplicateReason = "EXTERNAL_ID" | "COMPOSITE_KEY";

export interface SkippedTransaction {
  transaction: ParsedTransaction;
  reason: DuplicateReason;
}

export interface DeduplicationResult {
  toInsert: ParsedTransaction[];
  skipped: SkippedTransaction[];
}

function normalizeNumKey(value: number): string {
  return value.toFixed(6);
}

export function buildCompositeKey(input: {
  accountId: string;
  date: string;
  isin: string;
  type: TransactionType;
  quantity: number;
  unitPriceEur: number;
}): string {
  return [
    input.accountId,
    input.date,
    input.isin.trim().toUpperCase(),
    input.type,
    normalizeNumKey(input.quantity),
    normalizeNumKey(input.unitPriceEur),
  ].join("|");
}

export function deduplicateTransactions(
  incoming: ParsedTransaction[],
  existing: ExistingTransactionKey[],
  accountId: string
): DeduplicationResult {
  const seenExternalIds = new Set<string>();
  const seenCompositeKeys = new Set<string>();

  for (const row of existing) {
    if (row.accountId !== accountId) continue;
    if (row.externalId && row.externalId.trim() !== "") {
      seenExternalIds.add(row.externalId.trim());
    }
    seenCompositeKeys.add(buildCompositeKey(row));
  }

  const toInsert: ParsedTransaction[] = [];
  const skipped: SkippedTransaction[] = [];

  for (const tx of incoming) {
    const extId = tx.externalId?.trim() || null;
    if (extId && seenExternalIds.has(extId)) {
      skipped.push({ transaction: tx, reason: "EXTERNAL_ID" });
      continue;
    }

    const compositeKey = buildCompositeKey({
      accountId,
      date: tx.date,
      isin: tx.isin,
      type: tx.type,
      quantity: tx.quantity,
      unitPriceEur: tx.unitPriceEur,
    });

    if (seenCompositeKeys.has(compositeKey)) {
      skipped.push({ transaction: tx, reason: "COMPOSITE_KEY" });
      continue;
    }

    if (extId) {
      seenExternalIds.add(extId);
    }
    seenCompositeKeys.add(compositeKey);
    toInsert.push(tx);
  }

  return { toInsert, skipped };
}

export interface CommitImportInput {
  accountId: string;
  transactions: ParsedTransaction[];
  instruments?: InstrumentPreviewDefault[];
  cashBalanceEur?: number | null;
}

export interface CommitImportResult {
  importedCount: number;
  skippedCount: number;
  instrumentsCreatedCount: number;
  importedIds: string[];
  skipped: SkippedTransaction[];
}

export async function commitImport(
  db: PlatformDb,
  userId: string,
  input: CommitImportInput
): Promise<CommitImportResult> {
  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, input.accountId), eq(accounts.userId, userId)))
    .limit(1);

  if (!account) {
    throw new Error(`Account "${input.accountId}" not found`);
  }

  const now = new Date().toISOString();

  const existingTxs = await db
    .select({
      accountId: transactions.accountId,
      date: transactions.date,
      isin: transactions.isin,
      type: transactions.type,
      quantity: transactions.quantity,
      unitPriceEur: transactions.unitPriceEur,
      externalId: transactions.externalId,
    })
    .from(transactions)
    .where(eq(transactions.accountId, input.accountId));

  const { toInsert, skipped } = deduplicateTransactions(
    input.transactions,
    existingTxs,
    input.accountId
  );

  const instrumentOverrides = new Map<string, InstrumentPreviewDefault>();
  for (const inst of input.instruments ?? []) {
    instrumentOverrides.set(inst.isin.trim().toUpperCase(), inst);
  }

  // Collect all ISINs needed by toInsert (plus any explicitly passed instruments)
  const neededIsins = new Map<string, InstrumentPreviewDefault>();
  for (const tx of toInsert) {
    const isin = tx.isin.trim().toUpperCase();
    if (!neededIsins.has(isin)) {
      const override = instrumentOverrides.get(isin);
      const tob = TOB_DEFAULTS[tx.assetType] ?? TOB_DEFAULTS.STOCK;
      neededIsins.set(
        isin,
        override ?? {
          isin,
          ticker: tx.ticker ?? null,
          name: tx.instrumentName || isin,
          assetType: tx.assetType,
          currency: tx.originalCurrency || "EUR",
          tobRate: tob.rate,
          tobCapEur: tob.capEur,
        }
      );
    }
  }

  let instrumentsCreatedCount = 0;
  const importedIds: string[] = [];

  await db.transaction(async (txDb) => {
    for (const [isin, inst] of neededIsins.entries()) {
      const [existingInst] = await txDb
        .select({ isin: instruments.isin })
        .from(instruments)
        .where(eq(instruments.isin, isin))
        .limit(1);

      if (!existingInst) {
        await txDb
          .insert(instruments)
          .values({
            isin,
            ticker: inst.ticker ?? null,
            name: inst.name || isin,
            assetType: inst.assetType,
            currency: inst.currency || "EUR",
            tobRate: inst.tobRate,
            tobCapEur: inst.tobCapEur,
            createdAt: now,
            updatedAt: now,
          });
        instrumentsCreatedCount++;
      } else if (instrumentOverrides.has(isin)) {
        // User explicitly edited TOB/assetType in preview or importer supplied a ticker
        await txDb
          .update(instruments)
          .set({
            ...(inst.ticker ? { ticker: inst.ticker } : {}),
            assetType: inst.assetType,
            tobRate: inst.tobRate,
            tobCapEur: inst.tobCapEur,
            updatedAt: now,
          })
          .where(eq(instruments.isin, isin));
      }
    }

    for (const row of toInsert) {
      const id = crypto.randomUUID();
      await txDb
        .insert(transactions)
        .values({
          id,
          accountId: input.accountId,
          isin: row.isin.trim().toUpperCase(),
          type: row.type,
          date: row.date,
          quantity: row.quantity,
          unitPriceEur: row.unitPriceEur,
          originalCurrency: row.originalCurrency || "EUR",
          originalUnitPrice: row.originalUnitPrice,
          fxRateToEur: row.fxRateToEur,
          feeEur: row.feeEur,
          tobEur: row.tobEur,
          fxFeeEur: row.fxFeeEur,
          taxWithheldEur: row.taxWithheldEur,
          externalId: row.externalId,
          notes: row.notes,
          createdAt: now,
        });
      importedIds.push(id);
    }

    if (typeof input.cashBalanceEur === "number" && Number.isFinite(input.cashBalanceEur)) {
      await txDb
        .update(accounts)
        .set({ cashBalanceEur: input.cashBalanceEur, updatedAt: now })
        .where(eq(accounts.id, input.accountId));
    }
  });

  return {
    importedCount: toInsert.length,
    skippedCount: skipped.length,
    instrumentsCreatedCount,
    importedIds,
    skipped,
  };
}
