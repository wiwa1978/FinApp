import { z } from "zod";

export const tobCalculatorRequestSchema = z.object({
  amountEur: z.number().min(0),
  tobRate: z.number().min(0).max(1),
  tobCapEur: z.number().min(0),
  tradesPerYear: z.number().int().min(1).default(1),
});

export type TobCalculatorRequest = z.infer<typeof tobCalculatorRequestSchema>;

export interface TobCalculatorResponse {
  singleTradeTobEur: number;
  annualTobEur: number;
}
