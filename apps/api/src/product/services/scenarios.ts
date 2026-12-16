import crypto from "node:crypto";
import { and, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import { scenarios, taxpayers } from "@product/db";
import {
  compareScenarios,
  getBuiltInScenarioPresets,
  type ScenarioComparisonResult,
  type ScenarioDefinition,
  type ScenarioPlannedTrade,
  type ScenarioPresetType,
} from "@product/core";
import { loadPortfolioEngineContext } from "./portfolioData";

export const plannedTradeSchema = z.object({
  id: z.string().min(1).default(() => crypto.randomUUID()),
  year: z.number().int().min(2026).max(2100),
  accountId: z.string().min(1),
  isin: z.string().min(1),
  action: z.enum(["SELL", "BUY", "SELL_AND_REBUY"]),
  quantity: z.number().positive(),
  overrideUnitPriceEur: z.number().positive().nullable().optional(),
});

export const scenarioPresetSchema = z.enum([
  "HOLD_BASELINE",
  "ANNUAL_HARVEST",
  "DO_NOTHING_2026_SELL_2027",
  "CUSTOM",
]);

export const createScenarioSchema = z.object({
  taxpayerId: z.string().min(1).optional(),
  name: z.string().trim().min(1, "Scenario name is required").max(120),
  horizonYears: z.number().int().min(1).max(20).default(5),
  annualGrowthRate: z.number().min(-0.5).max(1.0).default(0.07),
  preset: scenarioPresetSchema.default("CUSTOM"),
  plannedTrades: z.array(plannedTradeSchema).default([]),
});

export const updateScenarioSchema = z.object({
  name: z.string().trim().min(1, "Scenario name is required").max(120).optional(),
  horizonYears: z.number().int().min(1).max(20).optional(),
  annualGrowthRate: z.number().min(-0.5).max(1.0).optional(),
  preset: scenarioPresetSchema.optional(),
  plannedTrades: z.array(plannedTradeSchema).optional(),
});

export interface SavedScenarioRecord extends ScenarioDefinition {
  taxpayerId: string;
  createdAt: string;
  updatedAt: string;
}

interface StoredConfigJson {
  preset?: ScenarioPresetType;
  plannedTrades?: ScenarioPlannedTrade[];
}

function hydrateScenarioRow(
  row: typeof scenarios.$inferSelect
): SavedScenarioRecord {
  let parsed: StoredConfigJson = {};
  try {
    parsed = JSON.parse(row.configJson) as StoredConfigJson;
  } catch {
    parsed = {};
  }

  return {
    id: row.id,
    taxpayerId: row.taxpayerId,
    name: row.name,
    horizonYears: row.horizonYears,
    annualGrowthRate: row.annualGrowthRate,
    preset: parsed.preset ?? "CUSTOM",
    plannedTrades: Array.isArray(parsed.plannedTrades)
      ? parsed.plannedTrades
      : [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function getUserTaxpayerIds(db: PlatformDb, userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(eq(taxpayers.userId, userId));
  return rows.map((r) => r.id);
}

export async function listSavedScenarios(
  db: PlatformDb,
  userId: string,
  taxpayerId: string
): Promise<SavedScenarioRecord[]> {
  const [tp] = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(and(eq(taxpayers.id, taxpayerId), eq(taxpayers.userId, userId)))
    .limit(1);
  if (!tp) return [];

  const rows = await db
    .select()
    .from(scenarios)
    .where(eq(scenarios.taxpayerId, taxpayerId))
    .orderBy(desc(scenarios.updatedAt));

  return rows.map(hydrateScenarioRow);
}

export async function getSavedScenario(
  db: PlatformDb,
  userId: string,
  id: string
): Promise<SavedScenarioRecord | undefined> {
  const allowedTaxpayerIds = await getUserTaxpayerIds(db, userId);
  if (allowedTaxpayerIds.length === 0) return undefined;

  const [row] = await db
    .select()
    .from(scenarios)
    .where(and(eq(scenarios.id, id), inArray(scenarios.taxpayerId, allowedTaxpayerIds)))
    .limit(1);
  return row ? hydrateScenarioRow(row) : undefined;
}

export async function createSavedScenario(
  db: PlatformDb,
  userId: string,
  input: z.infer<typeof createScenarioSchema> & { taxpayerId: string }
): Promise<SavedScenarioRecord> {
  const [tp] = await db
    .select({ id: taxpayers.id })
    .from(taxpayers)
    .where(and(eq(taxpayers.id, input.taxpayerId), eq(taxpayers.userId, userId)))
    .limit(1);
  if (!tp) {
    throw new Error(`Taxpayer not found: ${input.taxpayerId}`);
  }

  const now = new Date().toISOString();
  const id = crypto.randomUUID();

  const configJson = JSON.stringify({
    preset: input.preset,
    plannedTrades: input.plannedTrades.map((t) => ({
      ...t,
      isin: t.isin.trim().toUpperCase(),
      overrideUnitPriceEur: t.overrideUnitPriceEur ?? null,
    })),
  });

  await db.insert(scenarios)
    .values({
      id,
      taxpayerId: input.taxpayerId,
      name: input.name.trim(),
      horizonYears: input.horizonYears,
      annualGrowthRate: input.annualGrowthRate,
      configJson,
      createdAt: now,
      updatedAt: now,
    });

  const created = await getSavedScenario(db, userId, id);
  if (!created) {
    throw new Error(`Failed to load created scenario: ${id}`);
  }
  return created;
}

export async function updateSavedScenario(
  db: PlatformDb,
  userId: string,
  id: string,
  input: z.infer<typeof updateScenarioSchema>
): Promise<SavedScenarioRecord | null> {
  const existing = await getSavedScenario(db, userId, id);
  if (!existing) {
    return null;
  }

  const nextPreset = input.preset ?? existing.preset;
  const nextTrades = input.plannedTrades
    ? input.plannedTrades.map((t) => ({
        ...t,
        isin: t.isin.trim().toUpperCase(),
        overrideUnitPriceEur: t.overrideUnitPriceEur ?? null,
      }))
    : existing.plannedTrades;

  const now = new Date().toISOString();
  await db.update(scenarios)
    .set({
      name: input.name !== undefined ? input.name.trim() : existing.name,
      horizonYears: input.horizonYears ?? existing.horizonYears,
      annualGrowthRate: input.annualGrowthRate ?? existing.annualGrowthRate,
      configJson: JSON.stringify({
        preset: nextPreset,
        plannedTrades: nextTrades,
      }),
      updatedAt: now,
    })
    .where(eq(scenarios.id, id));

  return (await getSavedScenario(db, userId, id)) ?? null;
}

export async function deleteSavedScenario(db: PlatformDb, userId: string, id: string): Promise<boolean> {
  const existing = await getSavedScenario(db, userId, id);
  if (!existing) {
    return false;
  }
  await db.delete(scenarios).where(eq(scenarios.id, id));
  return true;
}

export interface CompareScenariosParams {
  taxpayerId: string;
  horizonYears: number;
  annualGrowthRate: number;
  scenarioIds: string[];
}

export async function comparePortfolioScenarios(
  db: PlatformDb,
  userId: string,
  params: CompareScenariosParams
): Promise<ScenarioComparisonResult> {
  const ctx = await loadPortfolioEngineContext(db, userId);

  const activeProfile = ctx.taxProfiles.find(
    (p) => p.taxpayerId === params.taxpayerId
  );
  const startYear = activeProfile?.startYear ?? 2026;

  const builtInPresets = getBuiltInScenarioPresets(
    params.horizonYears,
    params.annualGrowthRate
  );
  const presetById = new Map(builtInPresets.map((p) => [p.id, p]));
  const savedList = await listSavedScenarios(db, userId, params.taxpayerId);
  const savedById = new Map(savedList.map((s) => [s.id, s]));

  const definitions: ScenarioDefinition[] = [];
  for (const id of params.scenarioIds) {
    const preset = presetById.get(id);
    if (preset) {
      definitions.push(preset);
      continue;
    }
    const saved = savedById.get(id);
    if (saved) {
      definitions.push({
        id: saved.id,
        name: saved.name,
        preset: saved.preset,
        horizonYears: params.horizonYears,
        annualGrowthRate: params.annualGrowthRate,
        plannedTrades: saved.plannedTrades,
      });
    }
  }

  return compareScenarios(
    {
      taxpayerId: params.taxpayerId,
      startYear,
      ...ctx,
    },
    definitions
  );
}
