import { z } from "zod";

export const simulatedSaleSchema = z.object({
  accountId: z.string().min(1),
  isin: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Date must be YYYY-MM-DD"),
  quantity: z.number().positive(),
  unitPriceEur: z.number().min(0),
  taxWithheldEur: z.number().min(0).nullable().optional(),
});

export const simulateRequestSchema = z.object({
  targetYear: z.number().int().min(2026).optional(),
  sales: z.array(simulatedSaleSchema).min(1),
});

export const compareScenariosRequestSchema = z.object({
  taxpayerId: z.string().min(1).optional(),
  horizonYears: z.number().int().min(1).max(20).default(5),
  annualGrowthRate: z.number().min(-0.5).max(1.0).default(0.07),
  scenarioIds: z.array(z.string().min(1)).min(1).max(3),
});

export type SimulateRequestInput = z.infer<typeof simulateRequestSchema>;
export type CompareScenariosRequestInput = z.infer<typeof compareScenariosRequestSchema>;
