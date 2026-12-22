import crypto from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import { otherWealth, taxpayers, type OtherWealthCategory } from "@product/db";

export const otherWealthCategorySchema = z.enum([
  "PENSION_SAVINGS",
  "SAVINGS_ACCOUNT",
  "BONDS",
  "COMMODITIES",
  "REAL_ESTATE",
  "OTHER",
]);

export const createOtherWealthSchema = z.object({
  taxpayerId: z.string().min(1),
  ownershipShare: z.number().min(0.01).max(1).default(1),
  category: otherWealthCategorySchema,
  name: z.string().trim().min(1).max(120),
  currentValueEur: z.number().min(0),
  totalContributedEur: z.number().min(0).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

export const updateOtherWealthSchema = createOtherWealthSchema
  .omit({ taxpayerId: true })
  .partial();

export interface OtherWealthRecord {
  id: string;
  taxpayerId: string;
  ownershipShare: number;
  category: OtherWealthCategory;
  name: string;
  currentValueEur: number;
  totalContributedEur: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

async function getUserTaxpayerIds(db: PlatformDb, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(eq(taxpayers.userId, userId));
  return rows.map((r) => r.id);
}

export async function listOtherWealth(
  db: PlatformDb,
  userId: string,
  taxpayerId?: string
): Promise<OtherWealthRecord[]> {
  const allowedTaxpayerIds = await getUserTaxpayerIds(db, userId);
  if (allowedTaxpayerIds.length === 0) return [];
  if (taxpayerId && !allowedTaxpayerIds.includes(taxpayerId)) return [];

  const rows = taxpayerId
    ? await db
        .select()
        .from(otherWealth)
        .where(eq(otherWealth.taxpayerId, taxpayerId))
    : await db
        .select()
        .from(otherWealth)
        .where(inArray(otherWealth.taxpayerId, allowedTaxpayerIds));

  return rows.sort((a, b) => b.currentValueEur - a.currentValueEur);
}

export async function createOtherWealth(
  db: PlatformDb,
  userId: string,
  input: z.infer<typeof createOtherWealthSchema>
): Promise<OtherWealthRecord> {
  const parsed = createOtherWealthSchema.parse(input);
  const [tp] = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(and(eq(taxpayers.id, parsed.taxpayerId), eq(taxpayers.userId, userId)))
    .limit(1);
  if (!tp) {
    throw new Error(`Taxpayer not found: ${parsed.taxpayerId}`);
  }
  const now = nowIso();
  const record: OtherWealthRecord = {
    id: crypto.randomUUID(),
    taxpayerId: parsed.taxpayerId,
    ownershipShare: parsed.ownershipShare,
    category: parsed.category,
    name: parsed.name,
    currentValueEur: parsed.currentValueEur,
    totalContributedEur: parsed.totalContributedEur ?? null,
    notes: parsed.notes ?? null,
    createdAt: now,
    updatedAt: now,
  };

  await db.insert(otherWealth).values(record);
  return record;
}

export async function updateOtherWealth(
  db: PlatformDb,
  userId: string,
  id: string,
  patch: z.infer<typeof updateOtherWealthSchema>
): Promise<OtherWealthRecord | null> {
  const allowedTaxpayerIds = await getUserTaxpayerIds(db, userId);
  if (allowedTaxpayerIds.length === 0) return null;

  const [existing] = await db
    .select()
    .from(otherWealth)
    .where(and(eq(otherWealth.id, id), inArray(otherWealth.taxpayerId, allowedTaxpayerIds)))
    .limit(1);
  if (!existing) return null;

  const parsed = updateOtherWealthSchema.parse(patch);
  const updated: OtherWealthRecord = {
    ...existing,
    ownershipShare: parsed.ownershipShare ?? existing.ownershipShare,
    category: parsed.category ?? existing.category,
    name: parsed.name ?? existing.name,
    currentValueEur: parsed.currentValueEur ?? existing.currentValueEur,
    totalContributedEur:
      parsed.totalContributedEur !== undefined
        ? parsed.totalContributedEur
        : existing.totalContributedEur,
    notes: parsed.notes !== undefined ? parsed.notes : existing.notes,
    updatedAt: nowIso(),
  };

  await db.update(otherWealth)
    .set({
      ownershipShare: updated.ownershipShare,
      category: updated.category,
      name: updated.name,
      currentValueEur: updated.currentValueEur,
      totalContributedEur: updated.totalContributedEur,
      notes: updated.notes,
      updatedAt: updated.updatedAt,
    })
    .where(eq(otherWealth.id, id));

  return updated;
}

export async function deleteOtherWealth(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const allowedTaxpayerIds = await getUserTaxpayerIds(db, userId);
  if (allowedTaxpayerIds.length === 0) return false;

  const [existing] = await db
    .select()
    .from(otherWealth)
    .where(and(eq(otherWealth.id, id), inArray(otherWealth.taxpayerId, allowedTaxpayerIds)))
    .limit(1);
  if (!existing) return false;
  await db.delete(otherWealth).where(eq(otherWealth.id, id));
  return true;
}
