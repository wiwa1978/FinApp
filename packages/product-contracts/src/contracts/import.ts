import { z } from "zod";
import { assetTypeEnumSchema } from "./instruments";
import { transactionTypeEnumSchema } from "./transactions";

export const importColumnMappingSchema = z.object({
  date: z.string().min(1),
  isin: z.string().min(1),
  instrumentName: z.string().optional(),
  type: z.string().min(1),
  quantity: z.string().min(1),
  unitPrice: z.string().min(1),
  currency: z.string().optional(),
  fxRate: z.string().optional(),
  fee: z.string().optional(),
  tob: z.string().optional(),
  fxFee: z.string().optional(),
  externalId: z.string().optional(),
  assetType: z.string().optional(),
});

export const importPreviewJsonBodySchema = z.object({
  fileName: z.string().min(1),
  content: z.string(),
  manualMapping: importColumnMappingSchema.optional(),
});

export const parsedTransactionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isin: z.string().min(1),
  ticker: z.string().nullable().optional(),
  instrumentName: z.string(),
  assetType: assetTypeEnumSchema,
  type: transactionTypeEnumSchema,
  quantity: z.number().positive(),
  unitPriceEur: z.number().nonnegative(),
  originalCurrency: z.string().min(1),
  originalUnitPrice: z.number().nullable(),
  fxRateToEur: z.number().nullable(),
  feeEur: z.number().nonnegative(),
  tobEur: z.number().nonnegative(),
  fxFeeEur: z.number().nonnegative(),
  taxWithheldEur: z.number().nullable(),
  externalId: z.string().nullable(),
  notes: z.string().nullable(),
  rowNumber: z.number().int().positive(),
});

export const importInstrumentOverrideSchema = z.object({
  isin: z.string().min(1),
  ticker: z.string().nullable().optional(),
  name: z.string().min(1),
  assetType: assetTypeEnumSchema,
  currency: z.string().min(1),
  tobRate: z.number().nonnegative().max(1),
  tobCapEur: z.number().nonnegative(),
});

export const parsedDividendSchema = z.object({
  payDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  isin: z.string().min(1),
  instrumentName: z.string().optional(),
  grossEur: z.number().nonnegative(),
  foreignWithholdingEur: z.number().nonnegative().default(0),
  belgianRvEur: z.number().nonnegative().default(0),
  netEur: z.number().nonnegative().optional(),
  externalId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

export const importPreviewPositionRowSchema = z.object({
  id: z.string(),
  selected: z.boolean(),
  isin: z.string().min(1),
  ticker: z.string().nullable().optional(),
  instrumentName: z.string(),
  assetType: assetTypeEnumSchema,
  era: z.enum(["PRE_2026", "POST_2026"]),
  quantity: z.number().nonnegative(),
  unitPriceEur: z.number().nonnegative(),
  originalCurrency: z.string().min(1),
  displayUnitPrice: z.number().nonnegative(),
  fxRateToEur: z.number().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalCostEur: z.number().nonnegative(),
  feeEur: z.number().nonnegative(),
  tobEur: z.number().nonnegative(),
  fxFeeEur: z.number().nonnegative(),
  edited: z.boolean(),
  sourceTransactions: z.array(parsedTransactionSchema),
});

export const importPreviewCommitSchema = z.object({
  positions: z.array(importPreviewPositionRowSchema),
  sells: z.array(parsedTransactionSchema),
  otherTransactions: z.array(parsedTransactionSchema),
  includeSells: z.boolean(),
  mergeBuysPerInstrument: z.boolean(),
});

export const importCommitSchema = z.object({
  accountId: z.string().min(1),
  transactions: z.array(parsedTransactionSchema).default([]),
  previewCommit: importPreviewCommitSchema.optional(),
  dividends: z.array(parsedDividendSchema).optional(),
  instruments: z.array(importInstrumentOverrideSchema).optional(),
  cashBalanceEur: z.number().finite().nullable().optional(),
});

export type ImportCommitInput = z.infer<typeof importCommitSchema>;
