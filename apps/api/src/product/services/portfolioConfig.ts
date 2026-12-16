import crypto from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import type { PlatformDb } from "@platform/platform-db";
import {
  accountOwnerships,
  accountRegimeHistory,
  accounts,
  taxProfiles,
  taxpayers,
} from "@product/db";
import {
  DEFAULT_BROKER_FEE_SCHEDULES,
  type BrokerFeeSchedule,
  type BrokerType,
  type TaxRegime,
} from "@product/contracts";

export interface TaxpayerRecord {
  id: string;
  name: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaxProfileRecord {
  taxpayerId: string;
  startYear: number;
  baseExemptionEur: number;
  indexationRate: number;
  initialCarryForwardEur: number;
  updatedAt: string;
}

export interface AccountOwnershipInput {
  taxpayerId: string;
  ownershipShare: number;
}

export interface AccountRegimeOverrideInput {
  taxYear: number;
  taxRegime: TaxRegime;
}

export interface AccountRecord {
  id: string;
  name: string;
  broker: BrokerType;
  defaultTaxRegime: TaxRegime;
  withholdsTob: boolean;
  cashBalanceEur: number;
  feeSchedule: BrokerFeeSchedule;
  ownerships: Array<{
    id: string;
    taxpayerId: string;
    ownershipShare: number;
  }>;
  regimeHistory: Array<{
    id: string;
    taxYear: number;
    taxRegime: TaxRegime;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAccountInput {
  name: string;
  broker: BrokerType;
  defaultTaxRegime: TaxRegime;
  withholdsTob?: boolean;
  cashBalanceEur?: number;
  feeSchedule?: BrokerFeeSchedule;
  ownerships: AccountOwnershipInput[];
  regimeHistory?: AccountRegimeOverrideInput[];
}

export interface UpdateAccountInput {
  name?: string;
  broker?: BrokerType;
  defaultTaxRegime?: TaxRegime;
  withholdsTob?: boolean;
  cashBalanceEur?: number;
  feeSchedule?: BrokerFeeSchedule;
  ownerships?: AccountOwnershipInput[];
  regimeHistory?: AccountRegimeOverrideInput[];
}

export interface UpdateTaxProfileInput {
  startYear: number;
  baseExemptionEur: number;
  indexationRate: number;
  initialCarryForwardEur: number;
}

const DEFAULT_TAX_PROFILE = {
  startYear: 2026,
  baseExemptionEur: 10000,
  indexationRate: 0,
  initialCarryForwardEur: 0,
};

function validateOwnerships(ownerships: AccountOwnershipInput[]): void {
  if (ownerships.length === 0) {
    throw new Error("At least one Ownership Share is required");
  }
  const seen = new Set<string>();
  let total = 0;
  for (const item of ownerships) {
    if (seen.has(item.taxpayerId)) {
      throw new Error("Duplicate Taxpayer in Ownership Shares");
    }
    seen.add(item.taxpayerId);
    if (item.ownershipShare <= 0 || item.ownershipShare > 1) {
      throw new Error("Ownership Share must be between 0% and 100%");
    }
    total += item.ownershipShare;
  }
  if (Math.abs(total - 1) > 0.0001) {
    throw new Error("Ownership Shares must sum to 100%");
  }
}

async function createDefaultTaxProfileForTaxpayer(db: PlatformDb, taxpayerId: string): Promise<void> {
  const now = new Date().toISOString();
  await db.insert(taxProfiles)
    .values({
      taxpayerId,
      ...DEFAULT_TAX_PROFILE,
      updatedAt: now,
    })
    .onConflictDoNothing();
}

export async function listTaxpayers(db: PlatformDb, userId: string): Promise<TaxpayerRecord[]> {
  return db
    .select()
    .from(taxpayers)
    .where(eq(taxpayers.userId, userId))
    .orderBy(asc(taxpayers.createdAt));
}

export async function ensureDefaultTaxpayer(db: PlatformDb, userId: string): Promise<TaxpayerRecord[]> {
  const existing = await listTaxpayers(db, userId);
  if (existing.length > 0) {
    for (const tp of existing) {
      await createDefaultTaxProfileForTaxpayer(db, tp.id);
    }
    return existing;
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  await db.insert(taxpayers)
    .values({
      id,
      userId,
      name: "Primary Taxpayer",
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    });

  await createDefaultTaxProfileForTaxpayer(db, id);
  return listTaxpayers(db, userId);
}

export async function createTaxpayer(
  db: PlatformDb,
  userId: string,
  input: { name: string }
): Promise<TaxpayerRecord> {
  const trimmed = input.name.trim();
  if (!trimmed) {
    throw new Error("Taxpayer name is required");
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const existing = await listTaxpayers(db, userId);
  const record = {
    id,
    userId,
    name: trimmed,
    isDefault: existing.length === 0,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(taxpayers).values(record);
  await createDefaultTaxProfileForTaxpayer(db, id);
  return record;
}

export async function updateTaxpayer(
  db: PlatformDb,
  userId: string,
  id: string,
  input: { name: string }
): Promise<TaxpayerRecord> {
  const trimmed = input.name.trim();
  if (!trimmed) {
    throw new Error("Taxpayer name is required");
  }

  const now = new Date().toISOString();
  await db.update(taxpayers)
    .set({ name: trimmed, updatedAt: now })
    .where(and(eq(taxpayers.id, id), eq(taxpayers.userId, userId)));

  const [updated] = await db
    .select()
    .from(taxpayers)
    .where(and(eq(taxpayers.id, id), eq(taxpayers.userId, userId)))
    .limit(1);

  if (!updated) {
    throw new Error(`Taxpayer not found: ${id}`);
  }
  return updated;
}

export async function deleteTaxpayer(db: PlatformDb, userId: string, id: string): Promise<void> {
  const all = await listTaxpayers(db, userId);
  if (all.length <= 1) {
    throw new Error("Cannot delete the last remaining Taxpayer");
  }

  const target = all.find((t) => t.id === id);
  if (!target) {
    throw new Error(`Taxpayer not found: ${id}`);
  }

  await db.delete(taxpayers).where(and(eq(taxpayers.id, id), eq(taxpayers.userId, userId)));

  if (target.isDefault) {
    const remaining = await listTaxpayers(db, userId);
    const nextDefault = remaining[0];
    if (nextDefault) {
      await db.update(taxpayers)
        .set({ isDefault: true, updatedAt: new Date().toISOString() })
        .where(eq(taxpayers.id, nextDefault.id));
    }
  }
}

export async function getTaxProfile(
  db: PlatformDb,
  userId: string,
  taxpayerId: string
): Promise<TaxProfileRecord> {
  const [tp] = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(and(eq(taxpayers.id, taxpayerId), eq(taxpayers.userId, userId)))
    .limit(1);
  if (!tp) {
    throw new Error(`Taxpayer not found: ${taxpayerId}`);
  }

  const [existing] = await db
    .select()
    .from(taxProfiles)
    .where(eq(taxProfiles.taxpayerId, taxpayerId))
    .limit(1);

  if (existing) {
    return existing;
  }

  await createDefaultTaxProfileForTaxpayer(db, taxpayerId);
  const [created] = await db
    .select()
    .from(taxProfiles)
    .where(eq(taxProfiles.taxpayerId, taxpayerId))
    .limit(1);
  if (!created) {
    throw new Error(`Tax Profile not found for Taxpayer: ${taxpayerId}`);
  }
  return created;
}

export async function listTaxProfiles(db: PlatformDb, userId: string): Promise<TaxProfileRecord[]> {
  const userTaxpayers = await listTaxpayers(db, userId);
  const ids = userTaxpayers.map((t) => t.id);
  if (ids.length === 0) return [];
  return db.select().from(taxProfiles).where(inArray(taxProfiles.taxpayerId, ids));
}

export async function updateTaxProfile(
  db: PlatformDb,
  userId: string,
  taxpayerId: string,
  input: UpdateTaxProfileInput
): Promise<TaxProfileRecord> {
  const [tp] = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(and(eq(taxpayers.id, taxpayerId), eq(taxpayers.userId, userId)))
    .limit(1);
  if (!tp) {
    throw new Error(`Taxpayer not found: ${taxpayerId}`);
  }
  if (input.startYear < 2026) {
    throw new Error("Start year must be 2026 or later");
  }
  if (input.baseExemptionEur < 0) {
    throw new Error("Base Annual Exemption cannot be negative");
  }
  if (input.initialCarryForwardEur < 0 || input.initialCarryForwardEur > 5000) {
    throw new Error("Initial Carry-Forward must be between €0 and €5,000");
  }

  const now = new Date().toISOString();
  await db.insert(taxProfiles)
    .values({
      taxpayerId,
      startYear: input.startYear,
      baseExemptionEur: input.baseExemptionEur,
      indexationRate: input.indexationRate,
      initialCarryForwardEur: input.initialCarryForwardEur,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: taxProfiles.taxpayerId,
      set: {
        startYear: input.startYear,
        baseExemptionEur: input.baseExemptionEur,
        indexationRate: input.indexationRate,
        initialCarryForwardEur: input.initialCarryForwardEur,
        updatedAt: now,
      },
    });

  return getTaxProfile(db, userId, taxpayerId);
}

async function hydrateAccount(
  db: PlatformDb,
  row: typeof accounts.$inferSelect
): Promise<AccountRecord> {
  const ownerships = await db
    .select()
    .from(accountOwnerships)
    .where(eq(accountOwnerships.accountId, row.id));

  const regimeHistory = await db
    .select()
    .from(accountRegimeHistory)
    .where(eq(accountRegimeHistory.accountId, row.id))
    .orderBy(asc(accountRegimeHistory.taxYear));

  return {
    id: row.id,
    name: row.name,
    broker: row.broker,
    defaultTaxRegime: row.defaultTaxRegime,
    withholdsTob: row.withholdsTob,
    cashBalanceEur: row.cashBalanceEur ?? 0,
    feeSchedule: JSON.parse(row.feeScheduleJson) as BrokerFeeSchedule,
    ownerships: ownerships.map((o) => ({
      id: o.id,
      taxpayerId: o.taxpayerId,
      ownershipShare: o.ownershipShare,
    })),
    regimeHistory: regimeHistory.map((r) => ({
      id: r.id,
      taxYear: r.taxYear,
      taxRegime: r.taxRegime,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listAccounts(db: PlatformDb, userId: string): Promise<AccountRecord[]> {
  const rows = await db
    .select()
    .from(accounts)
    .where(eq(accounts.userId, userId))
    .orderBy(asc(accounts.createdAt));

  if (rows.length === 0) return [];
  const accountIds = rows.map((r) => r.id);

  const [allOwnerships, allRegimeHistory] = await Promise.all([
    db.select().from(accountOwnerships).where(inArray(accountOwnerships.accountId, accountIds)),
    db
      .select()
      .from(accountRegimeHistory)
      .where(inArray(accountRegimeHistory.accountId, accountIds))
      .orderBy(asc(accountRegimeHistory.taxYear)),
  ]);

  const ownershipsByAccount = new Map<string, typeof allOwnerships>();
  for (const o of allOwnerships) {
    const list = ownershipsByAccount.get(o.accountId) ?? [];
    list.push(o);
    ownershipsByAccount.set(o.accountId, list);
  }

  const regimeByAccount = new Map<string, typeof allRegimeHistory>();
  for (const r of allRegimeHistory) {
    const list = regimeByAccount.get(r.accountId) ?? [];
    list.push(r);
    regimeByAccount.set(r.accountId, list);
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    broker: row.broker,
    defaultTaxRegime: row.defaultTaxRegime,
    withholdsTob: row.withholdsTob,
    cashBalanceEur: row.cashBalanceEur ?? 0,
    feeSchedule: JSON.parse(row.feeScheduleJson) as BrokerFeeSchedule,
    ownerships: (ownershipsByAccount.get(row.id) ?? []).map((o) => ({
      id: o.id,
      taxpayerId: o.taxpayerId,
      ownershipShare: o.ownershipShare,
    })),
    regimeHistory: (regimeByAccount.get(row.id) ?? []).map((r) => ({
      id: r.id,
      taxYear: r.taxYear,
      taxRegime: r.taxRegime,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}

export async function createAccount(
  db: PlatformDb,
  userId: string,
  input: CreateAccountInput
): Promise<AccountRecord> {
  const trimmedName = input.name.trim();
  if (!trimmedName) {
    throw new Error("Account name is required");
  }
  validateOwnerships(input.ownerships);

  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const feeSchedule =
    input.feeSchedule ?? DEFAULT_BROKER_FEE_SCHEDULES[input.broker];

  const defaultWithholdsTob =
    input.broker === "BOLERO" ||
    input.broker === "SAXO" ||
    input.broker === "DEGIRO"
      ? true
      : input.defaultTaxRegime !== "FOREIGN";

  await db.transaction(async (tx) => {
    await tx.insert(accounts)
      .values({
        id,
        userId,
        name: trimmedName,
        broker: input.broker,
        defaultTaxRegime: input.defaultTaxRegime,
        withholdsTob: input.withholdsTob ?? defaultWithholdsTob,
        cashBalanceEur: input.cashBalanceEur ?? 0,
        feeScheduleJson: JSON.stringify(feeSchedule),
        createdAt: now,
        updatedAt: now,
      });

    for (const ownership of input.ownerships) {
      await tx.insert(accountOwnerships)
        .values({
          id: crypto.randomUUID(),
          accountId: id,
          taxpayerId: ownership.taxpayerId,
          ownershipShare: ownership.ownershipShare,
        });
    }

    for (const override of input.regimeHistory ?? []) {
      await tx.insert(accountRegimeHistory)
        .values({
          id: crypto.randomUUID(),
          accountId: id,
          taxYear: override.taxYear,
          taxRegime: override.taxRegime,
        });
    }
  });

  const [created] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).limit(1);
  if (!created) {
    throw new Error("Failed to create Account");
  }
  return hydrateAccount(db, created);
}

export async function updateAccount(
  db: PlatformDb,
  userId: string,
  id: string,
  input: UpdateAccountInput
): Promise<AccountRecord> {
  const [existing] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).limit(1);
  if (!existing) {
    throw new Error(`Account not found: ${id}`);
  }

  if (input.ownerships) {
    validateOwnerships(input.ownerships);
  }

  const now = new Date().toISOString();
  const nextName = input.name !== undefined ? input.name.trim() : existing.name;
  if (!nextName) {
    throw new Error("Account name is required");
  }

  await db.transaction(async (tx) => {
    await tx.update(accounts)
      .set({
        name: nextName,
        broker: input.broker ?? existing.broker,
        defaultTaxRegime: input.defaultTaxRegime ?? existing.defaultTaxRegime,
        withholdsTob:
          input.withholdsTob !== undefined
            ? input.withholdsTob
            : existing.withholdsTob,
        cashBalanceEur:
          input.cashBalanceEur !== undefined
            ? input.cashBalanceEur
            : existing.cashBalanceEur,
        feeScheduleJson: input.feeSchedule
          ? JSON.stringify(input.feeSchedule)
          : existing.feeScheduleJson,
        updatedAt: now,
      })
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)));

    if (input.ownerships) {
      await tx.delete(accountOwnerships)
        .where(eq(accountOwnerships.accountId, id));
      for (const ownership of input.ownerships) {
        await tx.insert(accountOwnerships)
          .values({
            id: crypto.randomUUID(),
            accountId: id,
            taxpayerId: ownership.taxpayerId,
            ownershipShare: ownership.ownershipShare,
          });
      }
    }

    if (input.regimeHistory) {
      await tx.delete(accountRegimeHistory)
        .where(eq(accountRegimeHistory.accountId, id));
      for (const override of input.regimeHistory) {
        await tx.insert(accountRegimeHistory)
          .values({
            id: crypto.randomUUID(),
            accountId: id,
            taxYear: override.taxYear,
            taxRegime: override.taxRegime,
          });
      }
    }
  });

  const [updated] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).limit(1);
  if (!updated) {
    throw new Error(`Account not found: ${id}`);
  }
  return hydrateAccount(db, updated);
}

export async function deleteAccount(db: PlatformDb, userId: string, id: string): Promise<void> {
  const [existing] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId))).limit(1);
  if (!existing) {
    throw new Error(`Account not found: ${id}`);
  }
  await db.delete(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
}

export function getEffectiveTaxRegime(
  account: Pick<AccountRecord, "defaultTaxRegime" | "regimeHistory">,
  taxYear: number
): TaxRegime {
  const override = account.regimeHistory.find((r) => r.taxYear === taxYear);
  return override ? override.taxRegime : account.defaultTaxRegime;
}
