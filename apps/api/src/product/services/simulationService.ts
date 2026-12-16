import type { PlatformDb } from "@platform/platform-db";
import {
  simulateSales,
  type SimulatedSaleInput,
  type SimulationDelta,
  type TaxEngineResult,
} from "@product/core";
import {
  estimateSingleLegFriction,
  type FrictionBreakdown,
} from "@product/core";
import { loadPortfolioEngineContext } from "./portfolioData";

export interface SimulatedSaleFriction extends FrictionBreakdown {
  accountId: string;
  isin: string;
  quantity: number;
  unitPriceEur: number;
  tradeValueEur: number;
}

export interface PortfolioSimulationResponse {
  targetYear: number;
  before: TaxEngineResult;
  after: TaxEngineResult;
  deltas: Record<string, SimulationDelta>;
  frictionCosts: SimulatedSaleFriction[];
  totalFrictionCostEur: number;
}

export async function runPortfolioSimulation(
  db: PlatformDb,
  userId: string,
  params: {
    sales: SimulatedSaleInput[];
    targetYear?: number;
  }
): Promise<PortfolioSimulationResponse> {
  if (params.sales.length === 0) {
    throw new Error("At least one simulated sale position is required");
  }

  const ctx = await loadPortfolioEngineContext(db, userId);

  const accountById = new Map(ctx.accounts.map((a) => [a.id, a]));
  const instrumentByIsin = new Map(ctx.instruments.map((i) => [i.isin, i]));

  const normalizedSales: SimulatedSaleInput[] = params.sales.map((s) => {
    const account = accountById.get(s.accountId);
    if (!account) {
      throw new Error(`Account not found: ${s.accountId}`);
    }
    const normalizedIsin = s.isin.trim().toUpperCase();
    const instrument = instrumentByIsin.get(normalizedIsin);
    if (!instrument) {
      throw new Error(`Instrument not found: ${normalizedIsin}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}/.test(s.date)) {
      throw new Error(`Invalid sale date: ${s.date}`);
    }
    if (!Number.isFinite(s.quantity) || s.quantity <= 0) {
      throw new Error("Simulated sale quantity must be greater than 0");
    }
    if (!Number.isFinite(s.unitPriceEur) || s.unitPriceEur < 0) {
      throw new Error("Simulated sale price cannot be negative");
    }

    return {
      accountId: s.accountId,
      isin: normalizedIsin,
      date: s.date,
      quantity: s.quantity,
      unitPriceEur: s.unitPriceEur,
      taxWithheldEur: s.taxWithheldEur ?? null,
    };
  });

  const maxSaleYear = normalizedSales.reduce((max, s) => {
    const yr = Number(s.date.slice(0, 4));
    return Number.isInteger(yr) && yr > max ? yr : max;
  }, params.targetYear ?? 2026);
  const targetYear = Math.max(params.targetYear ?? 2026, maxSaleYear);

  const simResult = simulateSales(
    {
      ...ctx,
      targetYear,
    },
    normalizedSales
  );

  const frictionCosts: SimulatedSaleFriction[] = normalizedSales.map((s) => {
    const account = accountById.get(s.accountId)!;
    const instrument = instrumentByIsin.get(s.isin)!;
    const tradeValueEur = s.quantity * s.unitPriceEur;
    const breakdown = estimateSingleLegFriction({
      tradeValueEur,
      tobRate: instrument.tobRate,
      tobCapEur: instrument.tobCapEur,
      feeSchedule: account.feeSchedule,
      currency: instrument.currency,
    });

    return {
      accountId: s.accountId,
      isin: s.isin,
      quantity: s.quantity,
      unitPriceEur: s.unitPriceEur,
      tradeValueEur,
      ...breakdown,
    };
  });

  const totalFrictionCostEur = frictionCosts.reduce(
    (sum, f) => sum + f.totalEur,
    0
  );

  return {
    targetYear,
    before: simResult.before,
    after: simResult.after,
    deltas: simResult.deltas,
    frictionCosts,
    totalFrictionCostEur,
  };
}
