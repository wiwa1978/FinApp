import { z } from "zod";

export const assetTypeEnumSchema = z.enum([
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

export const createInstrumentSchema = z.object({
  isin: z.string().trim().min(1, "ISIN is required"),
  name: z.string().trim().min(1, "Instrument name is required"),
  ticker: z.string().trim().nullable().optional(),
  assetType: assetTypeEnumSchema.optional(),
  currency: z.string().trim().min(1).max(10).optional(),
  tobRate: z.number().min(0).max(1).optional(),
  tobCapEur: z.number().min(0).optional(),
  snapshotPrice2025Eur: z.number().min(0).nullable().optional(),
  snapshotPriceManual: z.boolean().optional(),
  currentPriceEur: z.number().min(0).nullable().optional(),
  currentPriceManual: z.boolean().optional(),
});

export const updateInstrumentSchema = z.object({
  name: z.string().trim().min(1).optional(),
  ticker: z.string().trim().max(32).nullable().optional(),
  assetType: assetTypeEnumSchema.optional(),
  currency: z.string().trim().min(1).max(10).optional(),
  tobRate: z.number().min(0).max(1).optional(),
  tobCapEur: z.number().min(0).optional(),
  snapshotPrice2025Eur: z.number().min(0).finite().nullable().optional(),
  snapshotPriceManual: z.boolean().optional(),
  currentPriceEur: z.number().min(0).finite().nullable().optional(),
  currentPriceManual: z.boolean().optional(),
});

export const weightedItemSchema = z.object({
  name: z.string().min(1),
  symbol: z.string().optional(),
  weightPct: z.number().min(0).max(100),
});

export const instrumentMetadataPatchSchema = z.object({
  sector: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  country: z.string().nullable().optional(),
  exchange: z.string().nullable().optional(),
  peRatio: z.number().nullable().optional(),
  ter: z.number().min(0).max(1).nullable().optional(),
  dividendYieldTtm: z.number().min(0).max(1).nullable().optional(),
  isBondMixed: z.boolean().optional(),
  holdings: z.array(weightedItemSchema).optional(),
  sectors: z.array(weightedItemSchema).optional(),
  regions: z.array(weightedItemSchema).optional(),
});

export const refreshMarketDataSchema = z
  .object({
    isins: z.array(z.string().min(1)).optional(),
    forceOverwriteManual: z.boolean().optional(),
  })
  .optional();

export type CreateInstrumentInput = z.infer<typeof createInstrumentSchema>;
export type UpdateInstrumentInput = z.infer<typeof updateInstrumentSchema>;
export type InstrumentMetadataPatchInput = z.infer<typeof instrumentMetadataPatchSchema>;
export type RefreshMarketDataInput = z.infer<typeof refreshMarketDataSchema>;
