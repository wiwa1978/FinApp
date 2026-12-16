import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, type SQL } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import { accounts, instruments, transactions } from "@product/db";
import {
  type OptimizerAccount,
  type OptimizerInstrument,
} from "@product/core";
import {
  calculateTaxSummary,
  type TaxEngineResult,
  type TaxEngineTaxpayer,
  type TaxEngineTaxProfile,
  type TaxEngineTransaction,
} from "@product/core";
import {
  TOB_DEFAULTS,
  type AssetType,
  type TransactionType,
} from "@product/contracts";
import {
  ensureDefaultTaxpayer,
  listAccounts,
  listTaxProfiles,
} from "./portfolioConfig";

export type InstrumentRecord = typeof instruments.$inferSelect;
export type TransactionRecord = typeof transactions.$inferSelect;

export interface CreateInstrumentInput {
  isin: string;
  name: string;
  ticker?: string | null;
  assetType?: AssetType;
  currency?: string;
  tobRate?: number;
  tobCapEur?: number;
  snapshotPrice2025Eur?: number | null;
  snapshotPriceManual?: boolean;
  currentPriceEur?: number | null;
  currentPriceManual?: boolean;
}

export interface UpdateInstrumentInput {
  name?: string;
  ticker?: string | null;
  assetType?: AssetType;
  currency?: string;
  tobRate?: number;
  tobCapEur?: number;
  snapshotPrice2025Eur?: number | null;
  snapshotPriceManual?: boolean;
  currentPriceEur?: number | null;
  currentPriceManual?: boolean;
}

export interface CreateTransactionInput {
  accountId: string;
  isin: string;
  type: TransactionType;
  date: string;
  quantity: number;
  unitPriceEur: number;
  originalCurrency?: string;
  originalUnitPrice?: number | null;
  fxRateToEur?: number | null;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
  taxWithheldEur?: number | null;
  splitRatio?: number | null;
  transferGroupId?: string | null;
  externalId?: string | null;
  notes?: string | null;
}

export interface UpdateTransactionInput {
  accountId?: string;
  isin?: string;
  type?: TransactionType;
  date?: string;
  quantity?: number;
  unitPriceEur?: number;
  originalCurrency?: string;
  originalUnitPrice?: number | null;
  fxRateToEur?: number | null;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
  taxWithheldEur?: number | null;
  splitRatio?: number | null;
  transferGroupId?: string | null;
  externalId?: string | null;
  notes?: string | null;
}

export interface TransactionFilters {
  accountId?: string;
  isin?: string;
  type?: TransactionType;
}

function normalizeIsin(isin: string): string {
  const normalized = isin.trim().toUpperCase();
  if (!normalized) {
    throw new Error("ISIN is required");
  }
  return normalized;
}

export async function listInstruments(db: PlatformDb): Promise<InstrumentRecord[]> {
  return db.select().from(instruments).orderBy(asc(instruments.name));
}

export async function getInstrument(
  db: PlatformDb,
  isin: string
): Promise<InstrumentRecord | undefined> {
  const [row] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, normalizeIsin(isin)))
    .limit(1);
  return row;
}

export async function createInstrument(
  db: PlatformDb,
  input: CreateInstrumentInput
): Promise<InstrumentRecord> {
  const isin = normalizeIsin(input.isin);
  const name = input.name.trim();
  if (!name) {
    throw new Error("Instrument name is required");
  }

  const existing = await getInstrument(db, isin);
  if (existing) {
    throw new Error(`Instrument already exists: ${isin}`);
  }

  const assetType: AssetType = input.assetType ?? "STOCK";
  const tobDefault = TOB_DEFAULTS[assetType];
  const now = new Date().toISOString();

  const snapshotPrice2025Eur = input.snapshotPrice2025Eur ?? null;
  const currentPriceEur = input.currentPriceEur ?? null;

  const record: InstrumentRecord = {
    isin,
    ticker: input.ticker?.trim().toUpperCase() || null,
    name,
    assetType,
    currency: (input.currency ?? "EUR").trim().toUpperCase(),
    tobRate: input.tobRate ?? tobDefault.rate,
    tobCapEur: input.tobCapEur ?? tobDefault.capEur,
    snapshotPrice2025Eur,
    snapshotPriceManual:
      input.snapshotPriceManual ?? snapshotPrice2025Eur !== null,
    currentPriceEur,
    currentPriceManual: input.currentPriceManual ?? currentPriceEur !== null,
    currentPriceUpdatedAt: currentPriceEur !== null ? now : null,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(instruments).values(record);
  return record;
}

export async function updateInstrument(
  db: PlatformDb,
  isin: string,
  input: UpdateInstrumentInput
): Promise<InstrumentRecord> {
  const normalized = normalizeIsin(isin);
  const existing = await getInstrument(db, normalized);
  if (!existing) {
    throw new Error(`Instrument not found: ${normalized}`);
  }

  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  if (!nextName) {
    throw new Error("Instrument name is required");
  }

  const now = new Date().toISOString();
  const nextSnapshot =
    input.snapshotPrice2025Eur !== undefined
      ? input.snapshotPrice2025Eur
      : existing.snapshotPrice2025Eur;
  const nextCurrent =
    input.currentPriceEur !== undefined
      ? input.currentPriceEur
      : existing.currentPriceEur;

  await db.update(instruments)
    .set({
      name: nextName,
      ticker:
        input.ticker !== undefined
          ? input.ticker?.trim().toUpperCase() || null
          : existing.ticker,
      assetType: input.assetType ?? existing.assetType,
      currency: input.currency
        ? input.currency.trim().toUpperCase()
        : existing.currency,
      tobRate: input.tobRate ?? existing.tobRate,
      tobCapEur: input.tobCapEur ?? existing.tobCapEur,
      snapshotPrice2025Eur: nextSnapshot,
      snapshotPriceManual:
        input.snapshotPriceManual ??
        (input.snapshotPrice2025Eur !== undefined
          ? input.snapshotPrice2025Eur !== null
          : existing.snapshotPriceManual),
      currentPriceEur: nextCurrent,
      currentPriceManual:
        input.currentPriceManual ??
        (input.currentPriceEur !== undefined
          ? input.currentPriceEur !== null
          : existing.currentPriceManual),
      currentPriceUpdatedAt:
        input.currentPriceEur !== undefined
          ? nextCurrent !== null
            ? now
            : null
          : existing.currentPriceUpdatedAt,
      updatedAt: now,
    })
    .where(eq(instruments.isin, normalized));

  const updated = await getInstrument(db, normalized);
  if (!updated) {
    throw new Error(`Instrument not found: ${normalized}`);
  }
  return updated;
}

export async function deleteInstrument(db: PlatformDb, isin: string): Promise<void> {
  const normalized = normalizeIsin(isin);
  const existing = await getInstrument(db, normalized);
  if (!existing) {
    throw new Error(`Instrument not found: ${normalized}`);
  }

  const [linked] = await db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.isin, normalized))
    .limit(1);
  if (linked) {
    throw new Error(
      `Cannot delete Instrument ${normalized} while transactions reference it`
    );
  }

  await db.delete(instruments).where(eq(instruments.isin, normalized));
}

function validateTransactionPayload(payload: {
  type: TransactionType;
  date: string;
  quantity: number;
  unitPriceEur: number;
  splitRatio?: number | null;
}): void {
  if (!/^\d{4}-\d{2}-\d{2}/.test(payload.date)) {
    throw new Error("Transaction date must be a valid ISO date (YYYY-MM-DD)");
  }

  if (payload.type === "SPLIT") {
    if (!payload.splitRatio || payload.splitRatio <= 0) {
      throw new Error("Split ratio must be greater than 0 for SPLIT transactions");
    }
    if (payload.quantity < 0) {
      throw new Error("Quantity cannot be negative");
    }
  } else {
    if (payload.quantity <= 0) {
      throw new Error("Quantity must be greater than 0");
    }
  }

  if (payload.unitPriceEur < 0) {
    throw new Error("Unit price (EUR) cannot be negative");
  }
}

async function getUserAccountIds(db: PlatformDb, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, userId));
  return rows.map((r) => r.id);
}

export async function listTransactions(
  db: PlatformDb,
  userId: string,
  filters: TransactionFilters = {}
): Promise<TransactionRecord[]> {
  const allowedAccountIds = await getUserAccountIds(db, userId);
  if (allowedAccountIds.length === 0) return [];

  const conditions: SQL[] = [inArray(transactions.accountId, allowedAccountIds)];
  if (filters.accountId) {
    if (!allowedAccountIds.includes(filters.accountId)) return [];
    conditions.push(eq(transactions.accountId, filters.accountId));
  }
  if (filters.isin) {
    conditions.push(eq(transactions.isin, normalizeIsin(filters.isin)));
  }
  if (filters.type) {
    conditions.push(eq(transactions.type, filters.type));
  }

  return db
    .select()
    .from(transactions)
    .where(and(...conditions))
    .orderBy(desc(transactions.date), desc(transactions.createdAt));
}

export async function getTransaction(
  db: PlatformDb,
  userId: string,
  id: string
): Promise<TransactionRecord | undefined> {
  const allowedAccountIds = await getUserAccountIds(db, userId);
  if (allowedAccountIds.length === 0) return undefined;
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), inArray(transactions.accountId, allowedAccountIds)))
    .limit(1);
  return row;
}

export async function createTransaction(
  db: PlatformDb,
  userId: string,
  input: CreateTransactionInput
): Promise<TransactionRecord> {
  const normalizedIsin = normalizeIsin(input.isin);
  validateTransactionPayload({
    type: input.type,
    date: input.date,
    quantity: input.quantity,
    unitPriceEur: input.unitPriceEur,
    splitRatio: input.splitRatio,
  });

  const [account] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, input.accountId), eq(accounts.userId, userId)))
    .limit(1);
  if (!account) {
    throw new Error(`Account not found: ${input.accountId}`);
  }

  const instrument = await getInstrument(db, normalizedIsin);
  if (!instrument) {
    throw new Error(`Instrument not found: ${normalizedIsin}`);
  }

  const now = new Date().toISOString();
  const record: TransactionRecord = {
    id: crypto.randomUUID(),
    accountId: input.accountId,
    isin: normalizedIsin,
    type: input.type,
    date: input.date,
    quantity: input.quantity,
    unitPriceEur: input.unitPriceEur,
    originalCurrency: (input.originalCurrency ?? "EUR").trim().toUpperCase(),
    originalUnitPrice: input.originalUnitPrice ?? null,
    fxRateToEur: input.fxRateToEur ?? null,
    feeEur: input.feeEur ?? 0,
    tobEur: input.tobEur ?? 0,
    fxFeeEur: input.fxFeeEur ?? 0,
    taxWithheldEur: input.taxWithheldEur ?? null,
    splitRatio: input.type === "SPLIT" ? (input.splitRatio ?? null) : null,
    transferGroupId: input.transferGroupId?.trim() || null,
    externalId: input.externalId?.trim() || null,
    notes: input.notes?.trim() || null,
    createdAt: now,
  };

  await db.insert(transactions).values(record);
  return record;
}

export async function updateTransaction(
  db: PlatformDb,
  userId: string,
  id: string,
  input: UpdateTransactionInput
): Promise<TransactionRecord> {
  const existing = await getTransaction(db, userId, id);
  if (!existing) {
    throw new Error(`Transaction not found: ${id}`);
  }

  const nextAccountId = input.accountId ?? existing.accountId;
  const nextIsin = input.isin ? normalizeIsin(input.isin) : existing.isin;
  const nextType = input.type ?? existing.type;
  const nextDate = input.date ?? existing.date;
  const nextQuantity = input.quantity ?? existing.quantity;
  const nextUnitPriceEur = input.unitPriceEur ?? existing.unitPriceEur;
  const nextSplitRatio =
    input.splitRatio !== undefined ? input.splitRatio : existing.splitRatio;

  validateTransactionPayload({
    type: nextType,
    date: nextDate,
    quantity: nextQuantity,
    unitPriceEur: nextUnitPriceEur,
    splitRatio: nextSplitRatio,
  });

  if (input.accountId && input.accountId !== existing.accountId) {
    const [account] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.id, nextAccountId), eq(accounts.userId, userId)))
      .limit(1);
    if (!account) {
      throw new Error(`Account not found: ${nextAccountId}`);
    }
  }

  if (input.isin && nextIsin !== existing.isin) {
    const instrument = await getInstrument(db, nextIsin);
    if (!instrument) {
      throw new Error(`Instrument not found: ${nextIsin}`);
    }
  }

  await db.update(transactions)
    .set({
      accountId: nextAccountId,
      isin: nextIsin,
      type: nextType,
      date: nextDate,
      quantity: nextQuantity,
      unitPriceEur: nextUnitPriceEur,
      originalCurrency: input.originalCurrency
        ? input.originalCurrency.trim().toUpperCase()
        : existing.originalCurrency,
      originalUnitPrice:
        input.originalUnitPrice !== undefined
          ? input.originalUnitPrice
          : existing.originalUnitPrice,
      fxRateToEur:
        input.fxRateToEur !== undefined
          ? input.fxRateToEur
          : existing.fxRateToEur,
      feeEur: input.feeEur ?? existing.feeEur,
      tobEur: input.tobEur ?? existing.tobEur,
      fxFeeEur: input.fxFeeEur ?? existing.fxFeeEur,
      taxWithheldEur:
        input.taxWithheldEur !== undefined
          ? input.taxWithheldEur
          : existing.taxWithheldEur,
      splitRatio: nextType === "SPLIT" ? nextSplitRatio : null,
      transferGroupId:
        input.transferGroupId !== undefined
          ? input.transferGroupId?.trim() || null
          : existing.transferGroupId,
      externalId:
        input.externalId !== undefined
          ? input.externalId?.trim() || null
          : existing.externalId,
      notes:
        input.notes !== undefined
          ? input.notes?.trim() || null
          : existing.notes,
    })
    .where(eq(transactions.id, id));

  const updated = await getTransaction(db, userId, id);
  if (!updated) {
    throw new Error(`Transaction not found: ${id}`);
  }
  return updated;
}

export async function deleteTransaction(db: PlatformDb, userId: string, id: string): Promise<void> {
  const existing = await getTransaction(db, userId, id);
  if (!existing) {
    throw new Error(`Transaction not found: ${id}`);
  }
  await db.delete(transactions).where(eq(transactions.id, id));
}

export interface PortfolioEngineContext {
  taxpayers: TaxEngineTaxpayer[];
  taxProfiles: TaxEngineTaxProfile[];
  accounts: OptimizerAccount[];
  instruments: OptimizerInstrument[];
  transactions: TaxEngineTransaction[];
}

export async function loadPortfolioEngineContext(db: PlatformDb, userId: string): Promise<PortfolioEngineContext> {
  const allTaxpayers = await ensureDefaultTaxpayer(db, userId);
  const allTaxProfiles = await listTaxProfiles(db, userId);
  const allAccounts = await listAccounts(db, userId);
  const allInstruments = await listInstruments(db);
  const accountIds = allAccounts.map((a) => a.id);
  const allTransactions = accountIds.length > 0
    ? await db
        .select()
        .from(transactions)
        .where(inArray(transactions.accountId, accountIds))
        .orderBy(asc(transactions.date), asc(transactions.createdAt))
    : [];

  return {
    taxpayers: allTaxpayers.map((t) => ({ id: t.id, name: t.name })),
    taxProfiles: allTaxProfiles.map((p) => ({
      taxpayerId: p.taxpayerId,
      startYear: p.startYear,
      baseExemptionEur: p.baseExemptionEur,
      indexationRate: p.indexationRate,
      initialCarryForwardEur: p.initialCarryForwardEur,
    })),
    accounts: allAccounts.map((a) => ({
      id: a.id,
      name: a.name,
      broker: a.broker,
      defaultTaxRegime: a.defaultTaxRegime,
      feeSchedule: a.feeSchedule,
      ownerships: a.ownerships.map((o) => ({
        taxpayerId: o.taxpayerId,
        ownershipShare: o.ownershipShare,
      })),
      regimeHistory: a.regimeHistory.map((r) => ({
        taxYear: r.taxYear,
        taxRegime: r.taxRegime,
      })),
    })),
    instruments: allInstruments.map((i) => ({
      isin: i.isin,
      name: i.name,
      ticker: i.ticker,
      currency: i.currency,
      tobRate: i.tobRate,
      tobCapEur: i.tobCapEur,
      snapshotPrice2025Eur: i.snapshotPrice2025Eur,
      currentPriceEur: i.currentPriceEur,
    })),
    transactions: allTransactions.map((t) => ({
      id: t.id,
      accountId: t.accountId,
      isin: t.isin,
      type: t.type,
      date: t.date,
      quantity: t.quantity,
      unitPriceEur: t.unitPriceEur,
      feeEur: t.feeEur,
      tobEur: t.tobEur,
      fxFeeEur: t.fxFeeEur,
      taxWithheldEur: t.taxWithheldEur,
      splitRatio: t.splitRatio,
      transferGroupId: t.transferGroupId,
    })),
  };
}

export async function computePortfolioTaxSummary(
  db: PlatformDb,
  userId: string,
  options: { targetYear?: number; asOfYear?: number } = {}
): Promise<TaxEngineResult> {
  const ctx = await loadPortfolioEngineContext(db, userId);
  return calculateTaxSummary({
    ...ctx,
    targetYear: options.targetYear,
    asOfYear: options.asOfYear,
  });
}
