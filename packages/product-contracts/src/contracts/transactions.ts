import { z } from "zod";

export const transactionTypeEnumSchema = z.enum([
  "BUY",
  "SELL",
  "SPLIT",
  "TRANSFER_IN",
  "TRANSFER_OUT",
]);

export const createTransactionSchema = z.object({
  accountId: z.string().min(1, "Account is required"),
  isin: z.string().trim().min(1, "ISIN is required"),
  type: transactionTypeEnumSchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Date must be YYYY-MM-DD"),
  quantity: z.number().min(0),
  unitPriceEur: z.number().min(0),
  originalCurrency: z.string().trim().min(1).max(10).optional(),
  originalUnitPrice: z.number().min(0).nullable().optional(),
  fxRateToEur: z.number().positive().nullable().optional(),
  feeEur: z.number().min(0).optional(),
  tobEur: z.number().min(0).optional(),
  fxFeeEur: z.number().min(0).optional(),
  taxWithheldEur: z.number().min(0).nullable().optional(),
  splitRatio: z.number().positive().nullable().optional(),
  transferGroupId: z.string().trim().nullable().optional(),
  externalId: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

export const updateTransactionSchema = z.object({
  accountId: z.string().min(1).optional(),
  isin: z.string().trim().min(1).optional(),
  type: transactionTypeEnumSchema.optional(),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}/, "Date must be YYYY-MM-DD")
    .optional(),
  quantity: z.number().min(0).optional(),
  unitPriceEur: z.number().min(0).optional(),
  originalCurrency: z.string().trim().min(1).max(10).optional(),
  originalUnitPrice: z.number().min(0).nullable().optional(),
  fxRateToEur: z.number().positive().nullable().optional(),
  feeEur: z.number().min(0).optional(),
  tobEur: z.number().min(0).optional(),
  fxFeeEur: z.number().min(0).optional(),
  taxWithheldEur: z.number().min(0).nullable().optional(),
  splitRatio: z.number().positive().nullable().optional(),
  transferGroupId: z.string().trim().nullable().optional(),
  externalId: z.string().trim().nullable().optional(),
  notes: z.string().trim().nullable().optional(),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
