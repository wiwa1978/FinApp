import type { ChartTimeframe } from "@product/contracts";

export interface TimeSeriesTransactionInput {
  date: string; // YYYY-MM-DD
  isin: string;
  type: "BUY" | "SELL" | "SPLIT" | "TRANSFER_IN" | "TRANSFER_OUT";
  quantity: number;
  unitPriceEur: number;
  splitRatio?: number | null;
  ownershipShare: number;
}

export interface TimeSeriesDividendInput {
  date: string; // YYYY-MM-DD
  netEur: number;
  ownershipShare: number;
}

export interface DailyPricePoint {
  date: string; // YYYY-MM-DD
  closeEur: number;
}

export interface PortfolioHistoryPoint {
  date: string;
  label: string;
  valueEur: number;
  investedEur: number;
  profitLossEur: number;
  twrPct: number;
  twrInclDivPct: number;
  mwrrPct?: number;
  mwrrInclDivPct?: number;
  hasBuy: boolean;
  hasSell: boolean;
}

export interface BenchmarkSeriesPoint {
  date: string;
  label: string;
  portfolioPct: number;
  msciWorldPct: number | null;
  sp500Pct: number | null;
  bel20Pct: number | null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function shiftDays(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function resolveTimeframeStartDate(
  timeframe: ChartTimeframe,
  asOfDate: string,
  earliestTxDate: string | null
): string {
  switch (timeframe) {
    case "1D":
      return shiftDays(asOfDate, -7);
    case "1W":
      return shiftDays(asOfDate, -7);
    case "1M":
      return shiftDays(asOfDate, -30);
    case "1J":
      return shiftDays(asOfDate, -365);
    case "YTD":
      return `${asOfDate.slice(0, 4)}-01-01`;
    case "ALL":
    default:
      return earliestTxDate ?? shiftDays(asOfDate, -365);
  }
}

function formatDateLabel(isoDate: string, timeframe: ChartTimeframe): string {
  const [y, m, d] = isoDate.split("-");
  if (timeframe === "ALL" || timeframe === "1J") {
    return `${d}/${m}/${y?.slice(2) ?? ""}`;
  }
  return `${d}/${m}`;
}

/**
 * Pure portfolio daily time-series engine computing Value, Invested Capital,
 * Profit/Loss, and chained Time-Weighted Return (TWR, ex-dividend and incl-dividend).
 */
export function computePortfolioTimeSeries(params: {
  transactions: TimeSeriesTransactionInput[];
  dividends?: TimeSeriesDividendInput[];
  priceHistoryByIsin: Record<string, DailyPricePoint[]>;
  currentPriceByIsin: Record<string, number | null>;
  timeframe: ChartTimeframe;
  asOfDate?: string;
}): PortfolioHistoryPoint[] {
  const asOfDate = params.asOfDate ?? new Date().toISOString().slice(0, 10);
  const sortedTxs = [...params.transactions].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const sortedDivs = [...(params.dividends ?? [])].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  if (sortedTxs.length === 0) {
    return [];
  }

  const earliestDate = sortedTxs[0]!.date;
  const startDate = resolveTimeframeStartDate(
    params.timeframe,
    asOfDate,
    earliestDate
  );

  // Build sorted date grid from all available price history dates + tx dates + asOfDate
  const dateSet = new Set<string>();
  dateSet.add(earliestDate);
  dateSet.add(asOfDate);
  for (const tx of sortedTxs) {
    dateSet.add(tx.date);
  }
  for (const series of Object.values(params.priceHistoryByIsin)) {
    for (const pt of series) {
      if (pt.date >= earliestDate && pt.date <= asOfDate) {
        dateSet.add(pt.date);
      }
    }
  }
  const allDates = Array.from(dateSet).sort();

  // Build fast lookup per ISIN with carry-forward last known price
  const priceMapByIsin = new Map<string, Map<string, number>>();
  for (const [isin, pts] of Object.entries(params.priceHistoryByIsin)) {
    const map = new Map<string, number>();
    for (const pt of pts) {
      map.set(pt.date, pt.closeEur);
    }
    priceMapByIsin.set(isin, map);
  }

  const holdings = new Map<string, number>(); // isin -> qty (scaled by ownershipShare)
  const lastPrice = new Map<string, number>();
  let investedEur = 0;
  let txIdx = 0;
  let divIdx = 0;

  let prevValueEur = 0;
  let twrFactor = 1;
  let twrInclDivFactor = 1;

  const fullPoints: Array<
    PortfolioHistoryPoint & { _netFlow: number; _divFlow: number }
  > = [];

  for (const date of allDates) {
    let netExternalFlowEur = 0;
    let hasBuy = false;
    let hasSell = false;

    while (txIdx < sortedTxs.length && sortedTxs[txIdx]!.date <= date) {
      const tx = sortedTxs[txIdx]!;
      const share = tx.ownershipShare;
      const qtyScaled = tx.quantity * share;
      const prevQty = holdings.get(tx.isin) ?? 0;

      if (tx.type === "BUY" || tx.type === "TRANSFER_IN") {
        holdings.set(tx.isin, prevQty + qtyScaled);
        const flow = qtyScaled * tx.unitPriceEur;
        investedEur += flow;
        netExternalFlowEur += flow;
        lastPrice.set(tx.isin, tx.unitPriceEur);
        if (tx.type === "BUY") hasBuy = true;
      } else if (tx.type === "SELL" || tx.type === "TRANSFER_OUT") {
        const nextQty = Math.max(0, prevQty - qtyScaled);
        holdings.set(tx.isin, nextQty);
        const flow = qtyScaled * tx.unitPriceEur;
        investedEur = Math.max(0, investedEur - flow);
        netExternalFlowEur -= flow;
        lastPrice.set(tx.isin, tx.unitPriceEur);
        if (tx.type === "SELL") hasSell = true;
      } else if (tx.type === "SPLIT" && tx.splitRatio && tx.splitRatio > 0) {
        holdings.set(tx.isin, prevQty * tx.splitRatio);
        const prevP = lastPrice.get(tx.isin);
        if (prevP) {
          lastPrice.set(tx.isin, prevP / tx.splitRatio);
        }
      }
      txIdx += 1;
    }

    let dividendFlowEur = 0;
    while (divIdx < sortedDivs.length && sortedDivs[divIdx]!.date <= date) {
      const d = sortedDivs[divIdx]!;
      dividendFlowEur += d.netEur * d.ownershipShare;
      divIdx += 1;
    }

    // Update last known prices for this date
    for (const [isin, pMap] of priceMapByIsin.entries()) {
      const p = pMap.get(date);
      if (p != null && Number.isFinite(p) && p > 0) {
        lastPrice.set(isin, p);
      }
    }
    if (date === asOfDate) {
      for (const [isin, cp] of Object.entries(params.currentPriceByIsin)) {
        if (cp != null && Number.isFinite(cp) && cp > 0) {
          lastPrice.set(isin, cp);
        }
      }
    }

    let valueEur = 0;
    for (const [isin, qty] of holdings.entries()) {
      if (qty <= 1e-9) continue;
      const price =
        lastPrice.get(isin) ?? params.currentPriceByIsin[isin] ?? 0;
      valueEur += qty * price;
    }

    // TWR chaining: r_t = (V_t - CF_t) / V_{t-1} - 1
    if (prevValueEur > 1e-6) {
      const subPeriodReturn = (valueEur - netExternalFlowEur) / prevValueEur;
      if (Number.isFinite(subPeriodReturn) && subPeriodReturn > 0) {
        twrFactor *= subPeriodReturn;
      }
      const subPeriodReturnInclDiv =
        (valueEur - netExternalFlowEur + dividendFlowEur) / prevValueEur;
      if (
        Number.isFinite(subPeriodReturnInclDiv) &&
        subPeriodReturnInclDiv > 0
      ) {
        twrInclDivFactor *= subPeriodReturnInclDiv;
      }
    }

    prevValueEur = valueEur;

    fullPoints.push({
      date,
      label: formatDateLabel(date, params.timeframe),
      valueEur: round2(valueEur),
      investedEur: round2(investedEur),
      profitLossEur: round2(valueEur - investedEur),
      twrPct: round2((twrFactor - 1) * 100),
      twrInclDivPct: round2((twrInclDivFactor - 1) * 100),
      hasBuy,
      hasSell,
      _netFlow: netExternalFlowEur,
      _divFlow: dividendFlowEur,
    });
  }

  // Filter to timeframe window and re-base TWR & Modified Dietz MWRR to 0% at the start of the window
  const windowed = fullPoints.filter((pt) => pt.date >= startDate);
  const sliced = windowed.length > 0 ? windowed : fullPoints.slice(-1);

  if (sliced.length === 0) return [];

  const baseTwrFactor = 1 + sliced[0]!.twrPct / 100;
  const baseTwrInclDivFactor = 1 + sliced[0]!.twrInclDivPct / 100;
  const v0 = sliced[0]!.valueEur;
  const t0Ms = Date.parse(`${sliced[0]!.date}T00:00:00.000Z`);

  return sliced.map((pt, idx) => {
    const curFactor = 1 + pt.twrPct / 100;
    const curInclFactor = 1 + pt.twrInclDivPct / 100;

    let mwrrPct = 0;
    let mwrrInclDivPct = 0;
    if (idx > 0) {
      const tiMs = Date.parse(`${pt.date}T00:00:00.000Z`);
      const spanMs = Math.max(86_400_000, tiMs - t0Ms);
      let sumFlow = 0;
      let sumDiv = 0;
      let weightedFlow = 0;
      for (let k = 1; k <= idx; k++) {
        const flowPt = sliced[k]!;
        const tkMs = Date.parse(`${flowPt.date}T00:00:00.000Z`);
        const weight = Math.max(0, Math.min(1, (tiMs - tkMs) / spanMs));
        sumFlow += flowPt._netFlow;
        sumDiv += flowPt._divFlow;
        weightedFlow += flowPt._netFlow * weight;
      }
      const gain = pt.valueEur - v0 - sumFlow;
      const gainInclDiv = gain + sumDiv;
      const avgCap = v0 + weightedFlow;
      if (avgCap > 1e-6) {
        mwrrPct = round2((gain / avgCap) * 100);
        mwrrInclDivPct = round2((gainInclDiv / avgCap) * 100);
      }
    }

    const { _netFlow: _nf, _divFlow: _df, ...cleanPt } = pt;
    void _nf;
    void _df;

    return {
      ...cleanPt,
      twrPct:
        baseTwrFactor > 0
          ? round2((curFactor / baseTwrFactor - 1) * 100)
          : pt.twrPct,
      twrInclDivPct:
        baseTwrInclDivFactor > 0
          ? round2((curInclFactor / baseTwrInclDivFactor - 1) * 100)
          : pt.twrInclDivPct,
      mwrrPct,
      mwrrInclDivPct,
    };
  });
}

export interface TimeframePerformanceSummary {
  valueEur: number;
  deltaEur: number;
  /** Ratio (e.g. 0.1362 for 13.62%), matching formatPercent(). */
  deltaRatio: number;
}

/**
 * Computes the header value, euro delta, and percentage return ratio for the
 * selected chart timeframe and dividend/filter settings.
 */
export function computeTimeframePerformance(params: {
  points: PortfolioHistoryPoint[];
  timeframe: ChartTimeframe;
  inclDividend: boolean;
  totalValueEur: number;
  totalReturnEur: number;
  totalReturnPercent: number;
  hasAssetTypeFilter?: boolean;
  returnMethod?: "TWR" | "MWRR";
  cashBalanceEur?: number;
}): TimeframePerformanceSummary {
  const {
    points,
    timeframe,
    inclDividend,
    totalValueEur,
    totalReturnEur,
    totalReturnPercent,
    hasAssetTypeFilter = false,
    returnMethod = "TWR",
    cashBalanceEur = 0,
  } = params;

  if (points.length < 2) {
    return {
      valueEur: totalValueEur,
      deltaEur: totalReturnEur,
      deltaRatio: totalReturnPercent,
    };
  }

  const last = points[points.length - 1]!;
  const valueEur = hasAssetTypeFilter ? last.valueEur : totalValueEur;
  const pickPct = (pt: PortfolioHistoryPoint) => {
    if (returnMethod === "MWRR") {
      return inclDividend
        ? (pt.mwrrInclDivPct ?? pt.twrInclDivPct)
        : (pt.mwrrPct ?? pt.twrPct);
    }
    return inclDividend ? pt.twrInclDivPct : pt.twrPct;
  };
  const applyCashDrag = (pct: number, baseValueEur: number): number => {
    if (returnMethod !== "MWRR" || cashBalanceEur <= 0 || baseValueEur <= 0) {
      return pct / 100;
    }
    return (pct / 100) * (baseValueEur / (baseValueEur + cashBalanceEur));
  };

  if (timeframe === "ALL") {
    if (!hasAssetTypeFilter && returnMethod === "TWR") {
      return {
        valueEur: totalValueEur,
        deltaEur: totalReturnEur,
        deltaRatio: totalReturnPercent,
      };
    }
    const pct = pickPct(last);
    return {
      valueEur,
      deltaEur: hasAssetTypeFilter ? last.profitLossEur : totalReturnEur,
      deltaRatio: applyCashDrag(pct, points[0]!.valueEur || valueEur),
    };
  }

  if (timeframe === "1D") {
    const prev = points[points.length - 2]!;
    const prevTwr = 1 + pickPct(prev) / 100;
    const lastTwr = 1 + pickPct(last) / 100;
    const rawRatio = prevTwr > 0 ? lastTwr / prevTwr - 1 : 0;
    return {
      valueEur,
      deltaEur: round2(last.profitLossEur - prev.profitLossEur),
      deltaRatio:
        returnMethod === "MWRR" && cashBalanceEur > 0 && prev.valueEur > 0
          ? rawRatio * (prev.valueEur / (prev.valueEur + cashBalanceEur))
          : rawRatio,
    };
  }

  const first = points[0]!;
  const pct = pickPct(last);
  return {
    valueEur,
    deltaEur: round2(last.profitLossEur - first.profitLossEur),
    deltaRatio: applyCashDrag(pct, first.valueEur),
  };
}

/**
 * Aligns portfolio TWR % against benchmark index series normalized to 0% at window start.
 */
export function buildBenchmarkComparisonSeries(params: {
  portfolioPoints: PortfolioHistoryPoint[];
  benchmarks: {
    msciWorld?: DailyPricePoint[];
    sp500?: DailyPricePoint[];
    bel20?: DailyPricePoint[];
  };
}): BenchmarkSeriesPoint[] {
  const { portfolioPoints, benchmarks } = params;
  if (portfolioPoints.length === 0) return [];

  const buildNormalizedMap = (
    pts?: DailyPricePoint[]
  ): Map<string, number> | null => {
    if (!pts || pts.length === 0) return null;
    const sorted = [...pts].sort((a, b) => a.date.localeCompare(b.date));
    const startDate = portfolioPoints[0]!.date;
    let baseClose: number | null = null;
    const map = new Map<string, number>();

    for (const p of sorted) {
      if (p.date <= startDate) {
        baseClose = p.closeEur;
      }
      if (p.date >= startDate) {
        if (baseClose === null) baseClose = p.closeEur;
        if (baseClose > 0) {
          map.set(p.date, round2(((p.closeEur - baseClose) / baseClose) * 100));
        }
      }
    }
    return map.size > 0 ? map : null;
  };

  const msciMap = buildNormalizedMap(benchmarks.msciWorld);
  const spMap = buildNormalizedMap(benchmarks.sp500);
  const belMap = buildNormalizedMap(benchmarks.bel20);

  let lastMsci: number | null = null;
  let lastSp: number | null = null;
  let lastBel: number | null = null;

  return portfolioPoints.map((pt) => {
    if (msciMap?.has(pt.date)) lastMsci = msciMap.get(pt.date)!;
    if (spMap?.has(pt.date)) lastSp = spMap.get(pt.date)!;
    if (belMap?.has(pt.date)) lastBel = belMap.get(pt.date)!;

    return {
      date: pt.date,
      label: pt.label,
      portfolioPct: pt.twrPct,
      msciWorldPct: lastMsci,
      sp500Pct: lastSp,
      bel20Pct: lastBel,
    };
  });
}
