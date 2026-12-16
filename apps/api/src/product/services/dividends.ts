import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import {
  accounts,
  dividends,
  instruments,
  type DividendSource,
} from "@product/db";

export const createDividendSchema = z.object({
  accountId: z.string().min(1),
  isin: z.string().min(1),
  payDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  grossEur: z.number().min(0),
  foreignWithholdingEur: z.number().min(0).default(0),
  belgianRvEur: z.number().min(0).default(0),
  netEur: z.number().min(0).optional(),
  isExemptEligible: z.boolean().optional(),
  source: z.enum(["IMPORT", "MANUAL"]).default("MANUAL"),
  externalId: z.string().nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export const updateDividendSchema = createDividendSchema
  .omit({ accountId: true, isin: true })
  .partial();

export interface DividendRecord {
  id: string;
  accountId: string;
  isin: string;
  payDate: string;
  grossEur: number;
  foreignWithholdingEur: number;
  belgianRvEur: number;
  netEur: number;
  isExemptEligible: boolean;
  source: DividendSource;
  externalId: string | null;
  notes: string | null;
  createdAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function getUserAccountIds(db: PlatformDb, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, userId));
  return rows.map((r) => r.id);
}

export async function listDividends(db: PlatformDb, userId: string, year?: number): Promise<DividendRecord[]> {
  const accountIds = await getUserAccountIds(db, userId);
  if (accountIds.length === 0) return [];
  const rows = await db
    .select()
    .from(dividends)
    .where(inArray(dividends.accountId, accountIds));
  const filtered = year
    ? rows.filter((r) => r.payDate.startsWith(`${year}-`))
    : rows;
  return filtered.sort((a, b) => b.payDate.localeCompare(a.payDate));
}

export async function createDividend(
  db: PlatformDb,
  userId: string,
  input: z.infer<typeof createDividendSchema>
): Promise<DividendRecord> {
  const parsed = createDividendSchema.parse(input);
  const [acc] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.id, parsed.accountId), eq(accounts.userId, userId)))
    .limit(1);
  if (!acc) {
    throw new Error(`Account not found: ${parsed.accountId}`);
  }

  const [inst] = await db
    .select()
    .from(instruments)
    .where(eq(instruments.isin, parsed.isin))
    .limit(1);

  const defaultEligible = inst ? inst.assetType === "STOCK" : true;
  const computedNet =
    parsed.netEur !== undefined
      ? parsed.netEur
      : Math.max(
          0,
          round2(
            parsed.grossEur - parsed.foreignWithholdingEur - parsed.belgianRvEur
          )
        );

  const record: DividendRecord = {
    id: crypto.randomUUID(),
    accountId: parsed.accountId,
    isin: parsed.isin,
    payDate: parsed.payDate,
    grossEur: round2(parsed.grossEur),
    foreignWithholdingEur: round2(parsed.foreignWithholdingEur),
    belgianRvEur: round2(parsed.belgianRvEur),
    netEur: round2(computedNet),
    isExemptEligible: parsed.isExemptEligible ?? defaultEligible,
    source: parsed.source,
    externalId: parsed.externalId ?? null,
    notes: parsed.notes ?? null,
    createdAt: nowIso(),
  };

  await db.insert(dividends).values(record);
  return record;
}

export async function updateDividend(
  db: PlatformDb,
  userId: string,
  id: string,
  patch: z.infer<typeof updateDividendSchema>
): Promise<DividendRecord | null> {
  const accountIds = await getUserAccountIds(db, userId);
  if (accountIds.length === 0) return null;

  const [existing] = await db
    .select()
    .from(dividends)
    .where(and(eq(dividends.id, id), inArray(dividends.accountId, accountIds)))
    .limit(1);
  if (!existing) return null;

  const parsed = updateDividendSchema.parse(patch);
  const grossEur =
    parsed.grossEur !== undefined ? round2(parsed.grossEur) : existing.grossEur;
  const foreignWithholdingEur =
    parsed.foreignWithholdingEur !== undefined
      ? round2(parsed.foreignWithholdingEur)
      : existing.foreignWithholdingEur;
  const belgianRvEur =
    parsed.belgianRvEur !== undefined
      ? round2(parsed.belgianRvEur)
      : existing.belgianRvEur;
  const netEur =
    parsed.netEur !== undefined
      ? round2(parsed.netEur)
      : Math.max(0, round2(grossEur - foreignWithholdingEur - belgianRvEur));

  const updated: DividendRecord = {
    ...existing,
    payDate: parsed.payDate ?? existing.payDate,
    grossEur,
    foreignWithholdingEur,
    belgianRvEur,
    netEur,
    isExemptEligible:
      parsed.isExemptEligible !== undefined
        ? parsed.isExemptEligible
        : existing.isExemptEligible,
    notes: parsed.notes !== undefined ? parsed.notes : existing.notes,
  };

  await db.update(dividends)
    .set({
      payDate: updated.payDate,
      grossEur: updated.grossEur,
      foreignWithholdingEur: updated.foreignWithholdingEur,
      belgianRvEur: updated.belgianRvEur,
      netEur: updated.netEur,
      isExemptEligible: updated.isExemptEligible,
      notes: updated.notes,
    })
    .where(eq(dividends.id, id));

  return updated;
}

export async function deleteDividend(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const accountIds = await getUserAccountIds(db, userId);
  if (accountIds.length === 0) return false;

  const [existing] = await db
    .select()
    .from(dividends)
    .where(and(eq(dividends.id, id), inArray(dividends.accountId, accountIds)))
    .limit(1);
  if (!existing) return false;
  await db.delete(dividends).where(eq(dividends.id, id));
  return true;
}

export async function importDividendsWithDedup(
  db: PlatformDb,
  userId: string,
  items: Array<z.infer<typeof createDividendSchema>>
): Promise<{ imported: number; skipped: number }> {
  const accountIds = await getUserAccountIds(db, userId);
  const existing = accountIds.length > 0
    ? await db.select().from(dividends).where(inArray(dividends.accountId, accountIds))
    : [];
  const seenExternalIds = new Set(
    existing
      .filter((e) => e.externalId)
      .map((e) => `${e.accountId}:${e.externalId}`)
  );
  const seenFingerprints = new Set(
    existing.map(
      (e) =>
        `${e.accountId}|${e.isin}|${e.payDate}|${e.grossEur.toFixed(2)}`
    )
  );

  let imported = 0;
  let skipped = 0;

  for (const item of items) {
    const extKey = item.externalId
      ? `${item.accountId}:${item.externalId}`
      : null;
    const fp = `${item.accountId}|${item.isin}|${item.payDate}|${round2(item.grossEur).toFixed(2)}`;

    if ((extKey && seenExternalIds.has(extKey)) || seenFingerprints.has(fp)) {
      skipped += 1;
      continue;
    }

    await createDividend(db, userId, { ...item, source: "IMPORT" });
    if (extKey) seenExternalIds.add(extKey);
    seenFingerprints.add(fp);
    imported += 1;
  }

  return { imported, skipped };
}
