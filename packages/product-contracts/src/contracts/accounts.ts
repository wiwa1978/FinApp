import { z } from "zod";

export const brokerEnumSchema = z.enum(["DEGIRO", "SAXO", "BOLERO", "FIDELITY", "MANUAL"]);
export const regimeEnumSchema = z.enum(["OPT_IN", "OPT_OUT", "FOREIGN"]);

export const feeScheduleSchema = z.object({
  commissionFixedEur: z.number().min(0),
  commissionPercent: z.number().min(0),
  commissionMinEur: z.number().min(0),
  commissionMaxEur: z.number().min(0).nullable(),
  fxFeePercent: z.number().min(0),
  handlingFeeEur: z.number().min(0),
});

export const accountOwnershipSchema = z.object({
  taxpayerId: z.string().min(1),
  ownershipShare: z.number().gt(0).lte(1),
});

export const accountRegimeOverrideSchema = z.object({
  taxYear: z.number().int().min(2026).max(2100),
  taxRegime: regimeEnumSchema,
});

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Account name is required"),
  broker: brokerEnumSchema,
  defaultTaxRegime: regimeEnumSchema,
  withholdsTob: z.boolean().optional(),
  cashBalanceEur: z.number().finite().optional(),
  feeSchedule: feeScheduleSchema.optional(),
  ownerships: z.array(accountOwnershipSchema).min(1),
  regimeHistory: z.array(accountRegimeOverrideSchema).optional(),
});

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1).optional(),
  broker: brokerEnumSchema.optional(),
  defaultTaxRegime: regimeEnumSchema.optional(),
  withholdsTob: z.boolean().optional(),
  cashBalanceEur: z.number().finite().optional(),
  feeSchedule: feeScheduleSchema.optional(),
  ownerships: z.array(accountOwnershipSchema).min(1).optional(),
  regimeHistory: z.array(accountRegimeOverrideSchema).optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
