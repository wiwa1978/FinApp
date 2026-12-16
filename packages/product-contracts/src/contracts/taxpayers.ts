import { z } from "zod";

export const createTaxpayerSchema = z.object({
  name: z.string().trim().min(1, "Taxpayer name is required"),
});

export const updateTaxpayerSchema = z.object({
  name: z.string().trim().min(1, "Taxpayer name is required"),
});

export const updateTaxProfileSchema = z.object({
  startYear: z.number().int().min(2026),
  baseExemptionEur: z.number().min(0),
  indexationRate: z.number().min(0).max(0.5),
  initialCarryForwardEur: z.number().min(0).max(5000),
});

export type CreateTaxpayerInput = z.infer<typeof createTaxpayerSchema>;
export type UpdateTaxpayerInput = z.infer<typeof updateTaxpayerSchema>;
export type UpdateTaxProfileInput = z.infer<typeof updateTaxProfileSchema>;
