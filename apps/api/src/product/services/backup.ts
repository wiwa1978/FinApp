import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import {
  accountOwnerships,
  accountRegimeHistory,
  accounts,
  dividends,
  fxRatesCache,
  instruments,
  scenarios,
  taxProfiles,
  taxpayers,
  transactions,
} from "@product/db";

export const BACKUP_APP_ID = "meerwaardebelasting" as const;
export const BACKUP_SCHEMA_VERSION = 1 as const;

const brokerTypeSchema = z.enum(["DEGIRO", "SAXO", "BOLERO", "FIDELITY", "MANUAL"]);
const taxRegimeSchema = z.enum(["OPT_IN", "OPT_OUT", "FOREIGN"]);
const assetTypeSchema = z.enum([
  "STOCK",
  "ETF_DIST",
  "ETF_ACC_NON_BE",
  "ETF_ACC_BE",
  "BOND",
  "COMMODITY",
  "FUND",
  "CRYPTO",
  "OTHER",
]);
const transactionTypeSchema = z.enum([
  "BUY",
  "SELL",
  "SPLIT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
]);

const taxpayerRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  isDefault: z.boolean(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const accountRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  broker: brokerTypeSchema,
  defaultTaxRegime: taxRegimeSchema,
  feeScheduleJson: z.string(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const accountOwnershipRowSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  taxpayerId: z.string().min(1),
  ownershipShare: z.number().finite(),
});

const accountRegimeHistoryRowSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  taxYear: z.number().int(),
  taxRegime: taxRegimeSchema,
});

const instrumentRowSchema = z.object({
  isin: z.string().min(1),
  ticker: z.string().nullable(),
  name: z.string().min(1),
  assetType: assetTypeSchema,
  currency: z.string().min(1),
  tobRate: z.number().finite(),
  tobCapEur: z.number().finite(),
  snapshotPrice2025Eur: z.number().finite().nullable(),
  snapshotPriceManual: z.boolean(),
  currentPriceEur: z.number().finite().nullable(),
  currentPriceManual: z.boolean(),
  currentPriceUpdatedAt: z.string().nullable(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const transactionRowSchema = z.object({
  id: z.string().min(1),
  accountId: z.string().min(1),
  isin: z.string().min(1),
  type: transactionTypeSchema,
  date: z.string().min(1),
  quantity: z.number().finite(),
  unitPriceEur: z.number().finite(),
  originalCurrency: z.string().min(1),
  originalUnitPrice: z.number().finite().nullable(),
  fxRateToEur: z.number().finite().nullable(),
  feeEur: z.number().finite(),
  tobEur: z.number().finite(),
  fxFeeEur: z.number().finite(),
  taxWithheldEur: z.number().finite().nullable(),
  splitRatio: z.number().finite().nullable(),
  transferGroupId: z.string().nullable(),
  externalId: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: z.string().min(1),
});

const fxRateCacheRowSchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  currency: z.string().min(1),
  rateToEur: z.number().finite(),
  source: z.string().min(1),
  fetchedAt: z.string().min(1),
});

const taxProfileRowSchema = z.object({
  taxpayerId: z.string().min(1),
  startYear: z.number().int(),
  baseExemptionEur: z.number().finite(),
  indexationRate: z.number().finite(),
  initialCarryForwardEur: z.number().finite(),
  updatedAt: z.string().min(1),
});

const scenarioRowSchema = z.object({
  id: z.string().min(1),
  taxpayerId: z.string().min(1),
  name: z.string().min(1),
  horizonYears: z.number().int(),
  annualGrowthRate: z.number().finite(),
  configJson: z.string(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

const backupTablesSchema = z.object({
  taxpayers: z.array(taxpayerRowSchema),
  accounts: z.array(accountRowSchema),
  accountOwnerships: z.array(accountOwnershipRowSchema),
  accountRegimeHistory: z.array(accountRegimeHistoryRowSchema),
  instruments: z.array(instrumentRowSchema),
  transactions: z.array(transactionRowSchema),
  fxRatesCache: z.array(fxRateCacheRowSchema),
  taxProfiles: z.array(taxProfileRowSchema),
  scenarios: z.array(scenarioRowSchema),
});

const databaseBackupSchema = z.object({
  schemaVersion: z.number().int(),
  app: z.literal(BACKUP_APP_ID),
  exportedAt: z.string().min(1),
  tables: backupTablesSchema,
});

export type BackupTables = z.infer<typeof backupTablesSchema>;
export type DatabaseBackup = z.infer<typeof databaseBackupSchema>;

export interface DatabaseTableCounts {
  taxpayers: number;
  accounts: number;
  accountOwnerships: number;
  accountRegimeHistory: number;
  instruments: number;
  transactions: number;
  fxRatesCache: number;
  taxProfiles: number;
  scenarios: number;
}

export interface RestoreBackupSummary {
  schemaVersion: number;
  exportedAt: string;
  counts: DatabaseTableCounts;
}

export interface ResetDatabaseSummary {
  counts: DatabaseTableCounts;
}

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

export async function exportDatabaseBackup(db: PlatformDb, userId: string): Promise<DatabaseBackup> {
  const userTaxpayers = await db
    .select()
    .from(taxpayers)
    .where(eq(taxpayers.userId, userId))
    .orderBy(asc(taxpayers.id));
  const userAccounts = await db
    .select()
    .from(accounts)
    .where(eq(accounts.userId, userId))
    .orderBy(asc(accounts.id));
  const tpIds = userTaxpayers.map((t) => t.id);
  const accIds = userAccounts.map((a) => a.id);

  const ownershipRows = accIds.length > 0
    ? await db.select().from(accountOwnerships).where(inArray(accountOwnerships.accountId, accIds)).orderBy(asc(accountOwnerships.id))
    : [];
  const regimeRows = accIds.length > 0
    ? await db.select().from(accountRegimeHistory).where(inArray(accountRegimeHistory.accountId, accIds)).orderBy(asc(accountRegimeHistory.id))
    : [];
  const txRows = accIds.length > 0
    ? await db.select().from(transactions).where(inArray(transactions.accountId, accIds)).orderBy(asc(transactions.date), asc(transactions.id))
    : [];
  const usedIsins = [...new Set(txRows.map((t) => t.isin))];
  const instRows = usedIsins.length > 0
    ? await db.select().from(instruments).where(inArray(instruments.isin, usedIsins)).orderBy(asc(instruments.isin))
    : [];
  const fxRows = await db.select().from(fxRatesCache).orderBy(asc(fxRatesCache.id));
  const profileRows = tpIds.length > 0
    ? await db.select().from(taxProfiles).where(inArray(taxProfiles.taxpayerId, tpIds)).orderBy(asc(taxProfiles.taxpayerId))
    : [];
  const scenarioRows = tpIds.length > 0
    ? await db.select().from(scenarios).where(inArray(scenarios.taxpayerId, tpIds)).orderBy(asc(scenarios.id))
    : [];

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    app: BACKUP_APP_ID,
    exportedAt: new Date().toISOString(),
    tables: {
      taxpayers: userTaxpayers,
      accounts: userAccounts,
      accountOwnerships: ownershipRows,
      accountRegimeHistory: regimeRows,
      instruments: instRows,
      transactions: txRows,
      fxRatesCache: fxRows,
      taxProfiles: profileRows,
      scenarios: scenarioRows,
    },
  };
}

export function validateBackupPayload(input: unknown): DatabaseBackup {
  if (
    typeof input === "object" &&
    input !== null &&
    "schemaVersion" in input &&
    typeof (input as { schemaVersion: unknown }).schemaVersion === "number" &&
    (input as { schemaVersion: number }).schemaVersion !== BACKUP_SCHEMA_VERSION
  ) {
    throw new BackupValidationError(
      `Unsupported backup schema version: ${(input as { schemaVersion: number }).schemaVersion} (expected ${BACKUP_SCHEMA_VERSION})`
    );
  }

  const parsed = databaseBackupSchema.safeParse(input);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const pathLabel = firstIssue?.path.join(".") || "root";
    throw new BackupValidationError(
      `Invalid backup payload at ${pathLabel}: ${firstIssue?.message ?? "malformed JSON"}`
    );
  }

  return parsed.data;
}

export async function restoreDatabaseBackup(
  db: PlatformDb,
  userId: string,
  payload: unknown
): Promise<RestoreBackupSummary> {
  const backup = validateBackupPayload(payload);
  const { tables } = backup;

  await db.transaction(async (tx) => {
    const existingTp = await tx.select({ id: taxpayers.id }).from(taxpayers).where(eq(taxpayers.userId, userId));
    const existingAcc = await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.userId, userId));
    const tpIds = existingTp.map((t) => t.id);
    const accIds = existingAcc.map((a) => a.id);

    // Delete only this user's data (children before parents)
    if (tpIds.length > 0) {
      await tx.delete(scenarios).where(inArray(scenarios.taxpayerId, tpIds));
      await tx.delete(taxProfiles).where(inArray(taxProfiles.taxpayerId, tpIds));
    }
    if (accIds.length > 0) {
      await tx.delete(transactions).where(inArray(transactions.accountId, accIds));
      await tx.delete(accountRegimeHistory).where(inArray(accountRegimeHistory.accountId, accIds));
      await tx.delete(accountOwnerships).where(inArray(accountOwnerships.accountId, accIds));
    }
    await tx.delete(accounts).where(eq(accounts.userId, userId));
    await tx.delete(taxpayers).where(eq(taxpayers.userId, userId));

    // Insert parents before children (scoped to userId)
    if (tables.taxpayers.length > 0) {
      await tx.insert(taxpayers).values(tables.taxpayers.map((t) => ({ ...t, userId })));
    }
    if (tables.accounts.length > 0) {
      await tx.insert(accounts).values(tables.accounts.map((a) => ({ ...a, userId })));
    }
    if (tables.instruments.length > 0) {
      await tx.insert(instruments).values(tables.instruments).onConflictDoNothing();
    }
    if (tables.accountOwnerships.length > 0) {
      await tx.insert(accountOwnerships).values(tables.accountOwnerships);
    }
    if (tables.accountRegimeHistory.length > 0) {
      await tx.insert(accountRegimeHistory).values(tables.accountRegimeHistory);
    }
    if (tables.transactions.length > 0) {
      await tx.insert(transactions).values(tables.transactions);
    }
    if (tables.fxRatesCache.length > 0) {
      await tx.insert(fxRatesCache).values(tables.fxRatesCache).onConflictDoNothing();
    }
    if (tables.taxProfiles.length > 0) {
      await tx.insert(taxProfiles).values(tables.taxProfiles);
    }
    if (tables.scenarios.length > 0) {
      await tx.insert(scenarios).values(tables.scenarios);
    }
  });

  return {
    schemaVersion: backup.schemaVersion,
    exportedAt: backup.exportedAt,
    counts: {
      taxpayers: tables.taxpayers.length,
      accounts: tables.accounts.length,
      accountOwnerships: tables.accountOwnerships.length,
      accountRegimeHistory: tables.accountRegimeHistory.length,
      instruments: tables.instruments.length,
      transactions: tables.transactions.length,
      fxRatesCache: tables.fxRatesCache.length,
      taxProfiles: tables.taxProfiles.length,
      scenarios: tables.scenarios.length,
    },
  };
}

export async function resetAccountData(
  db: PlatformDb,
  userId: string,
  accountId: string
): Promise<ResetDatabaseSummary> {
  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, accountId), eq(accounts.userId, userId)))
    .limit(1);

  if (!account) {
    throw new Error(`Account "${accountId}" not found`);
  }

  const counts = await db.transaction(async (tx): Promise<DatabaseTableCounts> => {
    await tx.delete(dividends).where(eq(dividends.accountId, accountId));
    const deletedTxRows = await tx
      .delete(transactions)
      .where(eq(transactions.accountId, accountId))
      .returning({ id: transactions.id });
    const deletedTransactions = deletedTxRows.length;
    await tx.update(accounts)
      .set({ cashBalanceEur: 0, updatedAt: new Date().toISOString() })
      .where(eq(accounts.id, accountId));

    const usedIsins = new Set<string>([
      ...(await tx.select({ isin: transactions.isin }).from(transactions)).map((r) => r.isin),
      ...(await tx.select({ isin: dividends.isin }).from(dividends)).map((r) => r.isin),
    ]);

    const allInst = await tx.select({ isin: instruments.isin }).from(instruments);
    const orphanIsins = allInst.map((r) => r.isin).filter((isin) => !usedIsins.has(isin));

    const deletedInstruments =
      orphanIsins.length > 0
        ? (await tx.delete(instruments).where(inArray(instruments.isin, orphanIsins)).returning({ isin: instruments.isin })).length
        : 0;

    return {
      taxpayers: 0,
      accounts: 0,
      accountOwnerships: 0,
      accountRegimeHistory: 0,
      instruments: deletedInstruments,
      transactions: deletedTransactions,
      fxRatesCache: 0,
      taxProfiles: 0,
      scenarios: 0,
    };
  });

  return { counts };
}

export async function resetDatabase(db: PlatformDb, userId: string): Promise<ResetDatabaseSummary> {
  const counts = await db.transaction(async (tx): Promise<DatabaseTableCounts> => {
    const existingTp = await tx.select({ id: taxpayers.id }).from(taxpayers).where(eq(taxpayers.userId, userId));
    const existingAcc = await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.userId, userId));
    const tpIds = existingTp.map((t) => t.id);
    const accIds = existingAcc.map((a) => a.id);

    const deletedScenarios = tpIds.length > 0
      ? (await tx.delete(scenarios).where(inArray(scenarios.taxpayerId, tpIds)).returning({ id: scenarios.id })).length
      : 0;
    const deletedTaxProfiles = tpIds.length > 0
      ? (await tx.delete(taxProfiles).where(inArray(taxProfiles.taxpayerId, tpIds)).returning({ id: taxProfiles.taxpayerId })).length
      : 0;
    const deletedTransactions = accIds.length > 0
      ? (await tx.delete(transactions).where(inArray(transactions.accountId, accIds)).returning({ id: transactions.id })).length
      : 0;
    const deletedAccountRegimeHistory = accIds.length > 0
      ? (await tx.delete(accountRegimeHistory).where(inArray(accountRegimeHistory.accountId, accIds)).returning({ id: accountRegimeHistory.id })).length
      : 0;
    const deletedAccountOwnerships = accIds.length > 0
      ? (await tx.delete(accountOwnerships).where(inArray(accountOwnerships.accountId, accIds)).returning({ id: accountOwnerships.id })).length
      : 0;
    const deletedAccounts = (await tx.delete(accounts).where(eq(accounts.userId, userId)).returning({ id: accounts.id })).length;
    const deletedTaxpayers = (await tx.delete(taxpayers).where(eq(taxpayers.userId, userId)).returning({ id: taxpayers.id })).length;

    return {
      taxpayers: deletedTaxpayers,
      accounts: deletedAccounts,
      accountOwnerships: deletedAccountOwnerships,
      accountRegimeHistory: deletedAccountRegimeHistory,
      instruments: 0,
      transactions: deletedTransactions,
      fxRatesCache: 0,
      taxProfiles: deletedTaxProfiles,
      scenarios: deletedScenarios,
    };
  });

  return { counts };
}
