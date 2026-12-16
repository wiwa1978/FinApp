import type { DailyPricePoint } from "./portfolioTimeSeries";
import type { InstrumentMetadataRecord } from "@product/contracts";
import type { AssetType, BrokerType } from "@product/contracts";
import { normalizeSectorName, resolveEtfIndexProfile } from "./etfProfiles";

export interface AnalyticsHoldingInput {
  isin: string;
  name: string;
  ticker: string | null;
  assetType: AssetType;
  currency: string;
  quantity: number;
  currentPriceEur: number | null;
  costBasisEur: number;
  marketValueEur: number;
  unrealizedGainEur: number;
}

export interface AnalyticsTransactionFeeInput {
  isin: string;
  name: string;
  ticker?: string | null;
  broker?: BrokerType;
  isActiveHolding: boolean;
  feeEur: number;
  tobEur: number;
  fxFeeEur: number;
  investedEur: number;
}

export type RiskTier = "DEFENSIEF" | "NEUTRAAL" | "OFFENSIEF" | "SPECULATIEF";

export interface AllocationRow {
  name: string;
  valueEur: number;
  weightPct: number;
}

export interface DailyMoverItem {
  isin: string;
  name: string;
  ticker: string | null;
  changePct: number;
  changeEur: number;
}

export interface EtfXrayCompanyRow {
  name: string;
  symbol: string | null;
  totalWeightPct: number;
  sources: string[];
  contributions: Array<{ source: string; weightPct: number }>;
}

export interface FeePartialRow {
  key: string;
  date: string;
  quantity: number;
  unitPriceEur: number;
  investedEur: number;
  feesEur: number;
  feePct: number;
}

export interface FeePerInstrumentRow {
  key: string;
  isin: string;
  name: string;
  ticker: string | null;
  broker: BrokerType;
  isActive: boolean;
  investedEur: number;
  feesEur: number;
  feePct: number;
  transactionCount: number;
  partialsKind?: "fills" | "lots";
  partials?: FeePartialRow[];
}

export interface AnalyticsResult {
  summary: {
    totalMarketValueEur: number;
    totalCostBasisEur: number;
    unrealizedPnlEur: number;
    realizedPnlEur: number;
    netDividendsEur: number;
    dividendsThisYearEur: number;
    ytdReturnPct: number | null;
    totalPnlEur: number;
    totalPnlPct: number;
  };
  riskProfile: {
    annualizedVolatilityPct: number | null;
    betaVsMsciWorld: number | null;
    shockDrop10PctEstimate: number | null;
    riskTier: RiskTier;
    perHolding: Array<{
      isin: string;
      name: string;
      weightPct: number;
      volatilityPct: number | null;
      beta: number | null;
    }>;
  };
  dailyMovers: {
    gainers: DailyMoverItem[];
    losers: DailyMoverItem[];
  };
  allocation: {
    byType: AllocationRow[];
    bySector: AllocationRow[];
    byRegion: AllocationRow[];
    byCurrency: AllocationRow[];
  };
  concentration: {
    topPosition: {
      name: string;
      ticker: string | null;
      isEtf: boolean;
      weightPct: number;
    } | null;
    topCompany: {
      name: string;
      symbol: string | null;
      weightPct: number;
    } | null;
    topSector: {
      name: string;
      weightPct: number;
    } | null;
    topRegion: {
      name: string;
      weightPct: number;
    } | null;
    emergingAsiaWeightPct: number;
  };
  concentrationWarnings: Array<{
    code: string;
    severity: "info" | "warning";
    messageNl: string;
    messageEn: string;
  }>;
  etfXray: {
    etfCount: number;
    estimatedCompanyCount: number;
    weightedTerPct: number;
    estimatedAnnualTerEur: number;
    lastUpdatedAt: string | null;
    topUnderlyingCompanies: EtfXrayCompanyRow[];
    missingMetadataIsins: string[];
  };
  fees: {
    totalBrokerFeesEur: number;
    totalTobEur: number;
    totalFxFeesEur: number;
    totalAllFeesEur: number;
    feesPctOfInvested: number;
    activeFeesEur: number;
    soldFeesEur: number;
    activeTransactionCount: number;
    soldTransactionCount: number;
    totalTransactionCount: number;
    perInstrument: FeePerInstrumentRow[];
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round3(n: number): number {
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

function computeDailyReturns(
  series: DailyPricePoint[],
  maxTradingDays?: number
): Map<string, number> {
  const sliced =
    maxTradingDays && series.length > maxTradingDays + 1
      ? series.slice(-(maxTradingDays + 1))
      : series;
  const map = new Map<string, number>();
  for (let i = 1; i < sliced.length; i += 1) {
    const prev = sliced[i - 1]!.closeEur;
    const cur = sliced[i]!.closeEur;
    if (prev > 0 && cur > 0) {
      map.set(sliced[i]!.date, (cur - prev) / prev);
    }
  }
  return map;
}

export interface HistoricalFifoTxInput {
  id?: string;
  date: string;
  isin: string;
  name?: string;
  ticker?: string | null;
  broker?: BrokerType;
  type: "BUY" | "SELL" | "SPLIT" | "TRANSFER_IN" | "TRANSFER_OUT";
  quantity: number;
  unitPriceEur: number;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
  splitRatio?: number | null;
  notes?: string | null;
  ownershipShare: number;
}

interface StoredPartialFill {
  quantity: number;
  unitPriceEur: number;
  feeEur?: number;
  tobEur?: number;
  fxFeeEur?: number;
}

function parseStoredPartialFills(
  notes: string | null | undefined
): StoredPartialFill[] | null {
  if (!notes || !notes.includes("partialFills")) return null;
  try {
    const parsed = JSON.parse(notes) as { partialFills?: unknown };
    if (!Array.isArray(parsed?.partialFills) || parsed.partialFills.length <= 1) {
      return null;
    }
    const valid = parsed.partialFills.filter(
      (f): f is StoredPartialFill =>
        Boolean(f) &&
        typeof (f as StoredPartialFill).quantity === "number" &&
        typeof (f as StoredPartialFill).unitPriceEur === "number"
    );
    return valid.length > 1 ? valid : null;
  } catch {
    return null;
  }
}

/**
 * Computes all-time realized P&L (including pre-2026 sales), remaining
 * historical FIFO cost basis per ISIN, and FIFO-accurate fee rows per active
 * position and per sold event (including expandable partial fills / FIFO lots).
 * Never mixes Belgian 2025 snapshot basis.
 */
export function computeHistoricalFifoRealizedPnl(
  txs: HistoricalFifoTxInput[]
): {
  realizedPnlEur: number;
  openCostBasisByIsin: Map<string, number>;
  feePositionRows: FeePerInstrumentRow[];
} {
  const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date));
  const lotsByIsin = new Map<
    string,
    Array<{
      date: string;
      qty: number;
      price: number;
      feePerUnit: number;
      broker: BrokerType;
      name: string;
      ticker: string | null;
    }>
  >();
  let realizedPnlEur = 0;
  const soldRows: FeePerInstrumentRow[] = [];
  let sellIdx = 0;

  function consumeFifo(
    lots: Array<{
      date: string;
      qty: number;
      price: number;
      feePerUnit: number;
    }>,
    qtyToConsume: number
  ): {
    costSold: number;
    buyFeesConsumed: number;
    consumed: Array<{
      date: string;
      qty: number;
      price: number;
      cost: number;
      fees: number;
    }>;
  } {
    let rem = qtyToConsume;
    let costSold = 0;
    let buyFeesConsumed = 0;
    const consumed: Array<{
      date: string;
      qty: number;
      price: number;
      cost: number;
      fees: number;
    }> = [];
    while (rem > 1e-9 && lots.length > 0) {
      const lot = lots[0]!;
      const take = Math.min(rem, lot.qty);
      const cost = take * lot.price;
      const fees = take * lot.feePerUnit;
      costSold += cost;
      buyFeesConsumed += fees;
      consumed.push({
        date: lot.date,
        qty: take,
        price: lot.price,
        cost,
        fees,
      });
      lot.qty -= take;
      rem -= take;
      if (lot.qty <= 1e-9) lots.shift();
    }
    return { costSold, buyFeesConsumed, consumed };
  }

  for (const tx of sorted) {
    const share = tx.ownershipShare;
    if (share <= 0) continue;
    let lots = lotsByIsin.get(tx.isin);
    if (!lots) {
      lots = [];
      lotsByIsin.set(tx.isin, lots);
    }

    const txFees =
      ((tx.feeEur ?? 0) + (tx.tobEur ?? 0) + (tx.fxFeeEur ?? 0)) * share;
    const broker: BrokerType = tx.broker ?? "MANUAL";
    const name = tx.name ?? tx.isin;
    const ticker = tx.ticker ?? null;

    if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
      const qty = tx.quantity * share;
      lots.push({
        date: tx.date,
        qty,
        price: tx.unitPriceEur,
        feePerUnit: qty > 0 ? txFees / qty : 0,
        broker,
        name,
        ticker,
      });
    } else if (tx.type === "SPLIT" && tx.splitRatio && tx.splitRatio > 0) {
      for (const lot of lots) {
        lot.qty *= tx.splitRatio;
        lot.price /= tx.splitRatio;
        lot.feePerUnit /= tx.splitRatio;
      }
    } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
      const storedFills =
        tx.type === "SELL" ? parseStoredPartialFills(tx.notes) : null;

      if (tx.type === "SELL" && storedFills) {
        let totalCostSold = 0;
        let totalBuyFees = 0;
        const partialRows: FeePartialRow[] = [];

        storedFills.forEach((fill, idx) => {
          const fillQty = fill.quantity * share;
          const fillFees =
            ((fill.feeEur ?? 0) + (fill.tobEur ?? 0) + (fill.fxFeeEur ?? 0)) *
            share;
          const { costSold, buyFeesConsumed } = consumeFifo(lots!, fillQty);
          totalCostSold += costSold;
          totalBuyFees += buyFeesConsumed;
          const investedEur = round2(costSold);
          const feesEur = round2(buyFeesConsumed + fillFees);
          partialRows.push({
            key: `fill-${idx + 1}`,
            date: tx.date,
            quantity: round2(fillQty),
            unitPriceEur: fill.unitPriceEur,
            investedEur,
            feesEur,
            feePct:
              investedEur > 0 ? round3((feesEur / investedEur) * 100) : 0,
          });
        });

        const proceeds = tx.quantity * share * tx.unitPriceEur;
        realizedPnlEur += proceeds - totalCostSold - txFees;
        const investedEur = round2(totalCostSold);
        const totalRowFees = round2(totalBuyFees + txFees);
        sellIdx += 1;
        soldRows.push({
          key: `${tx.isin}::${broker}::SOLD::${tx.id ?? `${tx.date}-${sellIdx}`}`,
          isin: tx.isin,
          name,
          ticker,
          broker,
          isActive: false,
          investedEur,
          feesEur: totalRowFees,
          feePct:
            investedEur > 0 ? round3((totalRowFees / investedEur) * 100) : 0,
          transactionCount: storedFills.length,
          partialsKind: "fills",
          partials: partialRows,
        });
      } else {
        const { costSold, buyFeesConsumed, consumed } = consumeFifo(
          lots,
          tx.quantity * share
        );
        if (tx.type === "SELL") {
          const proceeds = tx.quantity * share * tx.unitPriceEur;
          realizedPnlEur += proceeds - costSold - txFees;
          const investedEur = round2(costSold);
          const totalRowFees = round2(buyFeesConsumed + txFees);
          const totalQty = tx.quantity * share;
          const lotPartials: FeePartialRow[] | undefined =
            consumed.length > 1
              ? consumed.map((c, idx) => {
                  const lotInvested = round2(c.cost);
                  const allocSellFee =
                    totalQty > 0 ? (c.qty / totalQty) * txFees : 0;
                  const lotFees = round2(c.fees + allocSellFee);
                  return {
                    key: `lot-${idx + 1}`,
                    date: c.date,
                    quantity: round2(c.qty),
                    unitPriceEur: c.price,
                    investedEur: lotInvested,
                    feesEur: lotFees,
                    feePct:
                      lotInvested > 0
                        ? round3((lotFees / lotInvested) * 100)
                        : 0,
                  };
                })
              : undefined;
          sellIdx += 1;
          soldRows.push({
            key: `${tx.isin}::${broker}::SOLD::${tx.id ?? `${tx.date}-${sellIdx}`}`,
            isin: tx.isin,
            name,
            ticker,
            broker,
            isActive: false,
            investedEur,
            feesEur: totalRowFees,
            feePct:
              investedEur > 0 ? round3((totalRowFees / investedEur) * 100) : 0,
            transactionCount: 1,
            partialsKind: lotPartials ? "lots" : undefined,
            partials: lotPartials,
          });
        }
      }
    }
  }

  const openCostBasisByIsin = new Map<string, number>();
  const activeRows: FeePerInstrumentRow[] = [];

  for (const [isin, lots] of lotsByIsin.entries()) {
    const cost = lots.reduce((s, l) => s + l.qty * l.price, 0);
    if (cost > 1e-9) {
      openCostBasisByIsin.set(isin, cost);
      const openFees = round2(
        lots.reduce((s, l) => s + l.qty * l.feePerUnit, 0)
      );
      const investedEur = round2(cost);
      const first = lots[0]!;
      activeRows.push({
        key: `${isin}::${first.broker}::ACTIVE`,
        isin,
        name: first.name,
        ticker: first.ticker,
        broker: first.broker,
        isActive: true,
        investedEur,
        feesEur: openFees,
        feePct: investedEur > 0 ? round3((openFees / investedEur) * 100) : 0,
        transactionCount: lots.length,
      });
    }
  }

  const feePositionRows = [...activeRows, ...soldRows].sort((a, b) => {
    if (b.feesEur !== a.feesEur) return b.feesEur - a.feesEur;
    return b.investedEur - a.investedEur;
  });

  return {
    realizedPnlEur: round2(realizedPnlEur),
    openCostBasisByIsin,
    feePositionRows,
  };
}

function computeStdDev(values: number[]): number | null {
  if (values.length < 5) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function computeBeta(
  assetReturns: Map<string, number>,
  benchReturns: Map<string, number>
): number | null {
  const pairs: Array<[number, number]> = [];
  for (const [date, rA] of assetReturns.entries()) {
    const rB = benchReturns.get(date);
    if (rB !== undefined) {
      pairs.push([rA, rB]);
    }
  }
  if (pairs.length < 10) return null;
  const meanA = pairs.reduce((s, p) => s + p[0], 0) / pairs.length;
  const meanB = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
  let cov = 0;
  let varB = 0;
  for (const [rA, rB] of pairs) {
    cov += (rA - meanA) * (rB - meanB);
    varB += (rB - meanB) ** 2;
  }
  if (varB <= 1e-12) return null;
  return round2(cov / varB);
}

function classifyRiskTier(volPct: number | null): RiskTier {
  if (volPct === null) return "NEUTRAAL";
  if (volPct < 10) return "DEFENSIEF";
  if (volPct < 18) return "NEUTRAAL";
  if (volPct < 30) return "OFFENSIEF";
  return "SPECULATIEF";
}

function assetTypeLabel(t: AssetType): string {
  if (t.startsWith("ETF")) return "ETFs";
  if (t === "STOCK") return "Aandelen";
  if (t === "BOND") return "Obligaties";
  if (t === "CRYPTO") return "Crypto";
  if (t === "FUND") return "Fondsen";
  return "Overig";
}

function normalizeCompanyKey(name: string): string {
  return name.trim().toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ");
}

export function computePortfolioAnalytics(params: {
  holdings: AnalyticsHoldingInput[];
  realizedPnlEur: number;
  netDividendsEur: number;
  dividendsThisYearEur?: number;
  ytdReturnPct?: number | null;
  priceHistoryByIsin: Record<string, DailyPricePoint[]>;
  benchmarkMsciWorldHistory: DailyPricePoint[];
  metadataByIsin: Record<string, InstrumentMetadataRecord>;
  feeItems: AnalyticsTransactionFeeInput[];
  feePositionRows?: FeePerInstrumentRow[];
}): AnalyticsResult {
  const {
    holdings,
    realizedPnlEur,
    netDividendsEur,
    dividendsThisYearEur = 0,
    ytdReturnPct = null,
    priceHistoryByIsin,
    benchmarkMsciWorldHistory,
    metadataByIsin,
    feeItems,
    feePositionRows,
  } = params;

  const totalMarketValueEur = round2(
    holdings.reduce((s, h) => s + h.marketValueEur, 0)
  );
  const totalCostBasisEur = round2(
    holdings.reduce((s, h) => s + h.costBasisEur, 0)
  );
  const unrealizedPnlEur = round2(
    holdings.reduce((s, h) => s + h.unrealizedGainEur, 0)
  );
  const totalPnlEur = round2(
    unrealizedPnlEur + realizedPnlEur + netDividendsEur
  );
  const totalPnlPct =
    totalCostBasisEur > 0 ? round2((totalPnlEur / totalCostBasisEur) * 100) : 0;

  // Risk Profile (trailing 1Y = 252 trading days when available)
  const RISK_WINDOW_DAYS = 252;
  const benchReturns = computeDailyReturns(
    benchmarkMsciWorldHistory,
    RISK_WINDOW_DAYS
  );
  const perHoldingRisk: AnalyticsResult["riskProfile"]["perHolding"] = [];
  const weightedReturnsByDate = new Map<string, number>();

  for (const h of holdings) {
    const weight =
      totalMarketValueEur > 0 ? h.marketValueEur / totalMarketValueEur : 0;
    const hist = priceHistoryByIsin[h.isin] ?? [];
    const returns = computeDailyReturns(hist, RISK_WINDOW_DAYS);
    const std = computeStdDev(Array.from(returns.values()));
    const volPct = std !== null ? round2(std * Math.sqrt(252) * 100) : null;
    const beta = computeBeta(returns, benchReturns);

    perHoldingRisk.push({
      isin: h.isin,
      name: h.name,
      weightPct: round2(weight * 100),
      volatilityPct: volPct,
      beta,
    });

    for (const [date, r] of returns.entries()) {
      weightedReturnsByDate.set(
        date,
        (weightedReturnsByDate.get(date) ?? 0) + r * weight
      );
    }
  }

  const portStd = computeStdDev(Array.from(weightedReturnsByDate.values()));
  const annualizedVolatilityPct =
    portStd !== null ? round2(portStd * Math.sqrt(252) * 100) : null;
  const betaVsMsciWorld = computeBeta(weightedReturnsByDate, benchReturns);
  const shockDrop10PctEstimate =
    betaVsMsciWorld !== null ? round2(betaVsMsciWorld * 10) : null;

  // Daily movers (compare live currentPriceEur against previous close when available)
  const todayIso = new Date().toISOString().slice(0, 10);
  const movers: DailyMoverItem[] = [];
  for (const h of holdings) {
    const hist = priceHistoryByIsin[h.isin] ?? [];
    let prev: number | null = null;
    let last: number | null = null;

    if (h.currentPriceEur != null && h.currentPriceEur > 0 && hist.length >= 1) {
      const lastPoint = hist[hist.length - 1]!;
      const prevClosePoint =
        lastPoint.date === todayIso && hist.length >= 2
          ? hist[hist.length - 2]!
          : lastPoint;
      if (
        prevClosePoint.closeEur > 0 &&
        Math.abs(h.currentPriceEur - prevClosePoint.closeEur) /
          prevClosePoint.closeEur >
          1e-6
      ) {
        prev = prevClosePoint.closeEur;
        last = h.currentPriceEur;
      }
    }

    if ((prev === null || last === null) && hist.length >= 2) {
      prev = hist[hist.length - 2]!.closeEur;
      last = hist[hist.length - 1]!.closeEur;
    }

    if (prev !== null && last !== null && prev > 0) {
      const changePct = round2(((last - prev) / prev) * 100);
      const changeEur = round2(h.quantity * (last - prev));
      movers.push({
        isin: h.isin,
        name: h.name,
        ticker: h.ticker,
        changePct,
        changeEur,
      });
    }
  }
  const gainers = [...movers]
    .filter((m) => m.changePct > 0)
    .sort((a, b) => b.changePct - a.changePct)
    .slice(0, 5);
  const losers = [...movers]
    .filter((m) => m.changePct < 0)
    .sort((a, b) => a.changePct - b.changePct)
    .slice(0, 5);

  // Allocation: Type, Sector, Region, Currency + ETF X-ray
  const typeMap = new Map<string, number>();
  const sectorMap = new Map<string, number>();
  const regionMap = new Map<string, number>();
  const currencyMap = new Map<string, number>();
  const underlyingMap = new Map<
    string,
    {
      displayName: string;
      symbol: string | null;
      weightPct: number;
      contributions: Map<string, number>;
    }
  >();

  let etfCount = 0;
  let etfValueEur = 0;
  let weightedTerSum = 0;
  let maxEtfConstituents = 0;
  let extraSmallEtfConstituents = 0;
  let directStockCount = 0;
  let lastUpdatedAt: string | null = null;
  const missingMetadataIsins: string[] = [];

  for (const h of holdings) {
    const weightPct =
      totalMarketValueEur > 0
        ? (h.marketValueEur / totalMarketValueEur) * 100
        : 0;
    const tLabel = assetTypeLabel(h.assetType);
    typeMap.set(tLabel, (typeMap.get(tLabel) ?? 0) + h.marketValueEur);

    const meta = metadataByIsin[h.isin];
    if (meta?.fetchedAt && (!lastUpdatedAt || meta.fetchedAt > lastUpdatedAt)) {
      lastUpdatedAt = meta.fetchedAt;
    }

    const isEtf = h.assetType.startsWith("ETF") || h.assetType === "FUND";
    const etfProfile = isEtf ? resolveEtfIndexProfile(h.isin, h.name) : null;

    if (isEtf) {
      etfCount += 1;
      etfValueEur += h.marketValueEur;
      if (meta?.ter != null) {
        weightedTerSum += h.marketValueEur * meta.ter;
      }
      if (!meta || (meta.holdings.length === 0 && meta.sectors.length === 0)) {
        missingMetadataIsins.push(h.isin);
      }
      if (etfProfile) {
        if (etfProfile.constituentCount > maxEtfConstituents) {
          if (maxEtfConstituents > 0 && maxEtfConstituents <= 50) {
            extraSmallEtfConstituents += Math.round(maxEtfConstituents * 0.1);
          }
          maxEtfConstituents = etfProfile.constituentCount;
        } else if (etfProfile.constituentCount <= 50) {
          extraSmallEtfConstituents += Math.round(etfProfile.constituentCount * 0.1);
        }
      } else if (meta?.holdings.length) {
        maxEtfConstituents = Math.max(maxEtfConstituents, meta.holdings.length);
      }
    } else if (h.assetType === "STOCK") {
      directStockCount += 1;
    }

    // Currency look-through (prefer ETF index currency exposure when available)
    if (isEtf && etfProfile && etfProfile.currencies.length > 0) {
      for (const c of etfProfile.currencies) {
        const contrib = (weightPct * c.weightPct) / 100;
        currencyMap.set(c.name, (currencyMap.get(c.name) ?? 0) + contrib);
      }
    } else {
      const ccy = h.currency.toUpperCase();
      currencyMap.set(ccy, (currencyMap.get(ccy) ?? 0) + weightPct);
    }

    // Sectors look-through
    if (meta && meta.sectors.length > 0) {
      for (const s of meta.sectors) {
        const sName = normalizeSectorName(s.name);
        const contrib = (weightPct * s.weightPct) / 100;
        sectorMap.set(sName, (sectorMap.get(sName) ?? 0) + contrib);
      }
    } else {
      const sName = meta?.sector
        ? normalizeSectorName(meta.sector)
        : "Overig / Onbekend";
      sectorMap.set(sName, (sectorMap.get(sName) ?? 0) + weightPct);
    }

    // Regions look-through (prefer metadata.regions, then ETF index profile, then single region)
    if (meta && meta.regions.length > 0) {
      for (const r of meta.regions) {
        const contrib = (weightPct * r.weightPct) / 100;
        regionMap.set(r.name, (regionMap.get(r.name) ?? 0) + contrib);
      }
    } else if (isEtf && etfProfile && etfProfile.regions.length > 0) {
      for (const r of etfProfile.regions) {
        const contrib = (weightPct * r.weightPct) / 100;
        regionMap.set(r.name, (regionMap.get(r.name) ?? 0) + contrib);
      }
    } else {
      const rName = meta?.region ?? "Wereld / Onbekend";
      regionMap.set(rName, (regionMap.get(rName) ?? 0) + weightPct);
    }

    // Underlying companies look-through (direct stock + ETF top holdings)
    if (isEtf && meta && meta.holdings.length > 0) {
      const sourceLabel = h.ticker ?? h.name;
      for (const uh of meta.holdings) {
        const contrib = (weightPct * uh.weightPct) / 100;
        const key = normalizeCompanyKey(uh.name);
        const entry = underlyingMap.get(key) ?? {
          displayName: uh.name,
          symbol: uh.symbol ?? null,
          weightPct: 0,
          contributions: new Map<string, number>(),
        };
        if (!entry.symbol && uh.symbol) entry.symbol = uh.symbol;
        entry.weightPct += contrib;
        entry.contributions.set(
          sourceLabel,
          (entry.contributions.get(sourceLabel) ?? 0) + contrib
        );
        underlyingMap.set(key, entry);
      }
    } else if (h.assetType === "STOCK") {
      const key = normalizeCompanyKey(h.name);
      const entry = underlyingMap.get(key) ?? {
        displayName: h.name,
        symbol: h.ticker ?? null,
        weightPct: 0,
        contributions: new Map<string, number>(),
      };
      if (!entry.symbol && h.ticker) entry.symbol = h.ticker;
      entry.weightPct += weightPct;
      entry.contributions.set(
        "Direct",
        (entry.contributions.get("Direct") ?? 0) + weightPct
      );
      underlyingMap.set(key, entry);
    }
  }

  const byType: AllocationRow[] = Array.from(typeMap.entries())
    .map(([name, valueEur]) => ({
      name,
      valueEur: round2(valueEur),
      weightPct:
        totalMarketValueEur > 0
          ? round2((valueEur / totalMarketValueEur) * 100)
          : 0,
    }))
    .sort((a, b) => b.valueEur - a.valueEur);

  const bySector: AllocationRow[] = Array.from(sectorMap.entries())
    .map(([name, weightPct]) => ({
      name,
      valueEur: round2((totalMarketValueEur * weightPct) / 100),
      weightPct: round2(weightPct),
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const byRegion: AllocationRow[] = Array.from(regionMap.entries())
    .map(([name, weightPct]) => ({
      name,
      valueEur: round2((totalMarketValueEur * weightPct) / 100),
      weightPct: round2(weightPct),
    }))
    .sort((a, b) => b.weightPct - a.weightPct);

  const byCurrency: AllocationRow[] = Array.from(currencyMap.entries())
    .map(([name, weightPct]) => ({
      name,
      valueEur: round2((totalMarketValueEur * weightPct) / 100),
      weightPct: round2(weightPct),
    }))
    .sort((a, b) => {
      if (a.name === "Overige") return 1;
      if (b.name === "Overige") return -1;
      return b.weightPct - a.weightPct;
    });

  const topUnderlyingCompanies: EtfXrayCompanyRow[] = Array.from(
    underlyingMap.values()
  )
    .map((info) => {
      const contributions = Array.from(info.contributions.entries())
        .map(([source, w]) => ({ source, weightPct: round2(w) }))
        .sort((a, b) => b.weightPct - a.weightPct);
      return {
        name: info.displayName,
        symbol: info.symbol,
        totalWeightPct: round2(info.weightPct),
        sources: contributions.map((c) => c.source),
        contributions,
      };
    })
    .sort((a, b) => b.totalWeightPct - a.totalWeightPct)
    .slice(0, 10);

  // Concentration metrics & warnings
  const concentrationWarnings: AnalyticsResult["concentrationWarnings"] = [];
  const topHolding = [...holdings].sort(
    (a, b) => b.marketValueEur - a.marketValueEur
  )[0];
  const topHoldingPct =
    topHolding && totalMarketValueEur > 0
      ? round2((topHolding.marketValueEur / totalMarketValueEur) * 100)
      : 0;
  const topHoldingIsEtf = topHolding
    ? topHolding.assetType.startsWith("ETF") || topHolding.assetType === "FUND"
    : false;

  if (topHolding && topHoldingPct > 25) {
    concentrationWarnings.push({
      code: "SINGLE_POSITION",
      severity: "warning",
      messageNl: `Grootste positie (${topHolding.name}) bedraagt ${topHoldingPct}% van je portefeuille (>25%).`,
      messageEn: `Largest position (${topHolding.name}) is ${topHoldingPct}% of your portfolio (>25%).`,
    });
  }

  const topSector = bySector[0] ?? null;
  if (
    topSector &&
    topSector.name !== "Overig / Onbekend" &&
    topSector.weightPct > 35
  ) {
    concentrationWarnings.push({
      code: "TOP_SECTOR",
      severity: "warning",
      messageNl: `Sectorconcentratie: ${topSector.name} bedraagt ${topSector.weightPct}% (>35%).`,
      messageEn: `Sector concentration: ${topSector.name} represents ${topSector.weightPct}% (>35%).`,
    });
  }

  const topRegion = byRegion[0] ?? null;
  if (
    topRegion &&
    topRegion.name !== "Wereld / Onbekend" &&
    topRegion.weightPct > 65
  ) {
    concentrationWarnings.push({
      code: "TOP_REGION",
      severity: "info",
      messageNl: `Regioconcentratie: ${topRegion.name} bedraagt ${topRegion.weightPct}% (>65%).`,
      messageEn: `Region concentration: ${topRegion.name} represents ${topRegion.weightPct}% (>65%).`,
    });
  }

  const emergingAsiaRow = byRegion.find(
    (r) =>
      r.name.toLowerCase().includes("opkomend") ||
      r.name.toLowerCase().includes("emerging")
  );
  const emergingAsiaWeightPct = emergingAsiaRow?.weightPct ?? 0;

  const topCompany = topUnderlyingCompanies[0] ?? null;

  const weightedTerPct =
    etfValueEur > 0 ? round2((weightedTerSum / etfValueEur) * 100) : 0;
  const estimatedAnnualTerEur = round2(weightedTerSum);
  const estimatedCompanyCount =
    maxEtfConstituents + extraSmallEtfConstituents + directStockCount;

  // Fees breakdown
  const totalBrokerFeesEur = round2(
    feeItems.reduce((s, f) => s + f.feeEur, 0)
  );
  const totalTobEur = round2(feeItems.reduce((s, f) => s + f.tobEur, 0));
  const totalFxFeesEur = round2(feeItems.reduce((s, f) => s + f.fxFeeEur, 0));
  const totalAllFeesEur = round2(
    totalBrokerFeesEur + totalTobEur + totalFxFeesEur
  );
  const totalInvestedForFees = feeItems.reduce((s, f) => s + f.investedEur, 0);

  const activeItems = feeItems.filter((f) => f.isActiveHolding);
  const soldItems = feeItems.filter((f) => !f.isActiveHolding);

  const activeFeesEur = round2(
    activeItems.reduce((s, f) => s + f.feeEur + f.tobEur + f.fxFeeEur, 0)
  );
  const soldFeesEur = round2(totalAllFeesEur - activeFeesEur);

  // Group fees per (isin, broker, isActiveHolding)
  const feeGroupMap = new Map<
    string,
    {
      isin: string;
      name: string;
      ticker: string | null;
      broker: BrokerType;
      isActive: boolean;
      investedEur: number;
      feesEur: number;
      transactionCount: number;
    }
  >();

  for (const f of feeItems) {
    const broker: BrokerType = f.broker ?? "MANUAL";
    const key = `${f.isin}::${broker}::${f.isActiveHolding ? "ACTIVE" : "SOLD"}`;
    const prev = feeGroupMap.get(key) ?? {
      isin: f.isin,
      name: f.name,
      ticker: f.ticker ?? null,
      broker,
      isActive: f.isActiveHolding,
      investedEur: 0,
      feesEur: 0,
      transactionCount: 0,
    };
    prev.investedEur += f.investedEur;
    prev.feesEur += f.feeEur + f.tobEur + f.fxFeeEur;
    prev.transactionCount += 1;
    feeGroupMap.set(key, prev);
  }

  let perInstrument: FeePerInstrumentRow[];
  let resolvedActiveFeesEur: number;
  let resolvedSoldFeesEur: number;
  let resolvedActiveCount: number;
  let resolvedSoldCount: number;
  let resolvedFeesPct: number;

  if (feePositionRows && feePositionRows.length > 0) {
    perInstrument = feePositionRows;
    const activeRows = feePositionRows.filter((r) => r.isActive);
    const soldRows = feePositionRows.filter((r) => !r.isActive);
    resolvedActiveFeesEur = round2(
      activeRows.reduce((s, r) => s + r.feesEur, 0)
    );
    resolvedSoldFeesEur = round2(soldRows.reduce((s, r) => s + r.feesEur, 0));
    resolvedActiveCount = activeRows.length;
    resolvedSoldCount = soldRows.length;
    const totalFifoInvested = feePositionRows.reduce(
      (s, r) => s + r.investedEur,
      0
    );
    resolvedFeesPct =
      totalFifoInvested > 0
        ? round3((totalAllFeesEur / totalFifoInvested) * 100)
        : 0;
  } else {
    perInstrument = Array.from(feeGroupMap.entries())
      .map(([key, row]) => {
        const investedEur = round2(row.investedEur);
        const feesEur = round2(row.feesEur);
        const feePct =
          investedEur > 0 ? round3((feesEur / investedEur) * 100) : 0;
        return {
          key,
          isin: row.isin,
          name: row.name,
          ticker: row.ticker,
          broker: row.broker,
          isActive: row.isActive,
          investedEur,
          feesEur,
          feePct,
          transactionCount: row.transactionCount,
        };
      })
      .sort((a, b) => {
        if (b.feesEur !== a.feesEur) return b.feesEur - a.feesEur;
        return b.investedEur - a.investedEur;
      });
    resolvedActiveFeesEur = activeFeesEur;
    resolvedSoldFeesEur = soldFeesEur;
    resolvedActiveCount = activeItems.length;
    resolvedSoldCount = soldItems.length;
    resolvedFeesPct =
      totalInvestedForFees > 0
        ? round3((totalAllFeesEur / totalInvestedForFees) * 100)
        : 0;
  }

  return {
    summary: {
      totalMarketValueEur,
      totalCostBasisEur,
      unrealizedPnlEur,
      realizedPnlEur: round2(realizedPnlEur),
      netDividendsEur: round2(netDividendsEur),
      dividendsThisYearEur: round2(dividendsThisYearEur),
      ytdReturnPct: ytdReturnPct !== null ? round2(ytdReturnPct) : null,
      totalPnlEur,
      totalPnlPct,
    },
    riskProfile: {
      annualizedVolatilityPct,
      betaVsMsciWorld,
      shockDrop10PctEstimate,
      riskTier: classifyRiskTier(annualizedVolatilityPct),
      perHolding: perHoldingRisk.sort((a, b) => b.weightPct - a.weightPct),
    },
    dailyMovers: { gainers, losers },
    allocation: { byType, bySector, byRegion, byCurrency },
    concentration: {
      topPosition: topHolding
        ? {
            name: topHolding.name,
            ticker: topHolding.ticker,
            isEtf: topHoldingIsEtf,
            weightPct: topHoldingPct,
          }
        : null,
      topCompany: topCompany
        ? {
            name: topCompany.name,
            symbol: topCompany.symbol,
            weightPct: topCompany.totalWeightPct,
          }
        : null,
      topSector: topSector
        ? { name: topSector.name, weightPct: topSector.weightPct }
        : null,
      topRegion: topRegion
        ? { name: topRegion.name, weightPct: topRegion.weightPct }
        : null,
      emergingAsiaWeightPct,
    },
    concentrationWarnings,
    etfXray: {
      etfCount,
      estimatedCompanyCount,
      weightedTerPct,
      estimatedAnnualTerEur,
      lastUpdatedAt,
      topUnderlyingCompanies,
      missingMetadataIsins,
    },
    fees: {
      totalBrokerFeesEur,
      totalTobEur,
      totalFxFeesEur,
      totalAllFeesEur,
      feesPctOfInvested: resolvedFeesPct,
      activeFeesEur: resolvedActiveFeesEur,
      soldFeesEur: resolvedSoldFeesEur,
      activeTransactionCount: resolvedActiveCount,
      soldTransactionCount: resolvedSoldCount,
      totalTransactionCount: feeItems.length,
      perInstrument,
    },
  };
}
