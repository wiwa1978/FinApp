export interface FireBaseParams {
  initialCapitalEur: number;
  initialUnrealizedGainEur: number;
  monthlyContributionEur: number;
  contributionGrowthPct: number;
  expectedReturnPct: number;
  terPct: number;
  tobPct: number;
  inflationPct: number;
  useRealTerms: boolean;
  annualExemptionEur: number;
  cgtRatePct: number;
}

export const DEFAULT_FIRE_BASE_PARAMS: FireBaseParams = {
  initialCapitalEur: 25_000,
  initialUnrealizedGainEur: 0,
  monthlyContributionEur: 500,
  contributionGrowthPct: 2,
  expectedReturnPct: 7,
  terPct: 0.2,
  tobPct: 0.12,
  inflationPct: 2.2,
  useRealTerms: false,
  annualExemptionEur: 10_000,
  cgtRatePct: 10,
};

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function getNetMonthlyRate(expectedReturnPct: number, terPct: number): number {
  const netAnnual = Math.max(-0.5, expectedReturnPct / 100 - Math.max(0, terPct) / 100);
  return Math.pow(1 + netAnnual, 1 / 12) - 1;
}

function deflate(value: number, year: number, inflationPct: number, useRealTerms: boolean): number {
  if (!useRealTerms || year <= 0) return value;
  const inf = Math.max(0, inflationPct) / 100;
  return value / Math.pow(1 + inf, year);
}

function computeExitCgt(
  balance: number,
  costBasis: number,
  exemptionEur: number,
  cgtRate: number
): number {
  const gain = Math.max(0, balance - costBasis);
  return Math.max(0, gain - exemptionEur) * cgtRate;
}

// ============================================================================
// 1. Accumulation & Tax-Gain Harvesting vs. Buy & Hold
// ============================================================================

export interface AccumulationYearRow {
  year: number;
  contributed: number;
  buyHoldGross: number;
  buyHoldNet: number;
  buyHoldExitCgt: number;
  harvestNet: number;
  harvestExitCgt: number;
  harvestTobCumulative: number;
  buyHoldTobCumulative: number;
}

export interface AccumulationResult {
  rows: AccumulationYearRow[];
  finalContributed: number;
  buyHoldGross: number;
  buyHoldNet: number;
  buyHoldExitCgt: number;
  buyHoldTobPaid: number;
  harvestNet: number;
  harvestExitCgt: number;
  harvestTobPaid: number;
  harvestAdvantageEur: number;
  breakEvenYear: number | null;
}

export function simulateAccumulation(
  base: FireBaseParams,
  horizonYears: number,
  enableCarryForward: boolean
): AccumulationResult {
  const horizon = clamp(Math.round(horizonYears), 1, 50);
  const monthlyRate = getNetMonthlyRate(base.expectedReturnPct, base.terPct);
  const tob = clamp(base.tobPct, 0, 5) / 100;
  const cgtRate = clamp(base.cgtRatePct, 0, 50) / 100;
  const baseExemption = Math.max(0, base.annualExemptionEur);
  const contribGrowth = clamp(base.contributionGrowthPct, 0, 20) / 100;

  const startBalance = Math.max(0, base.initialCapitalEur);
  const startGain = clamp(base.initialUnrealizedGainEur, 0, startBalance);
  const startBasis = Math.max(0, startBalance - startGain);

  let bhBalance = startBalance;
  let bhBasis = startBasis;
  let bhTob = 0;

  let hvBalance = startBalance;
  let hvBasis = startBasis;
  let hvTob = 0;
  let hvCarryForward = 0;

  let contributed = startBasis;
  let currentMonthly = Math.max(0, base.monthlyContributionEur);
  let breakEvenYear: number | null = null;

  const rows: AccumulationYearRow[] = [
    {
      year: 0,
      contributed: startBasis,
      buyHoldGross: startBalance,
      buyHoldNet: startBalance - computeExitCgt(startBalance, startBasis, baseExemption, cgtRate),
      buyHoldExitCgt: computeExitCgt(startBalance, startBasis, baseExemption, cgtRate),
      harvestNet: startBalance - computeExitCgt(startBalance, startBasis, baseExemption, cgtRate),
      harvestExitCgt: computeExitCgt(startBalance, startBasis, baseExemption, cgtRate),
      harvestTobCumulative: 0,
      buyHoldTobCumulative: 0,
    },
  ];

  for (let y = 1; y <= horizon; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      const tobPaidThisMonth = currentMonthly * tob;
      const netContrib = currentMonthly - tobPaidThisMonth;
      contributed += currentMonthly;

      bhBalance = (bhBalance + netContrib) * (1 + monthlyRate);
      bhBasis += currentMonthly;
      bhTob += tobPaidThisMonth;

      hvBalance = (hvBalance + netContrib) * (1 + monthlyRate);
      hvBasis += currentMonthly;
      hvTob += tobPaidThisMonth;
    }

    // Annual Tax-Gain Harvesting at year-end: realize up to available exemption tax-free
    const annualCap = baseExemption + (enableCarryForward ? hvCarryForward : 0);
    const hvGain = Math.max(0, hvBalance - hvBasis);
    let realizedGain = 0;

    if (hvGain > 0 && hvBalance > 0 && annualCap > 0) {
      realizedGain = Math.min(hvGain, annualCap);
      const sellFraction = realizedGain / hvGain;
      const grossSellAmount = hvBalance * sellFraction;
      // Sell TOB + rebuy TOB on the harvested amount
      const harvestCycleTob = grossSellAmount * tob * 2;
      hvBalance = Math.max(0, hvBalance - harvestCycleTob);
      // Step up cost basis by realized gain (minus TOB friction)
      hvBasis = Math.min(hvBalance, hvBasis + realizedGain - harvestCycleTob);
      hvTob += harvestCycleTob;
    }

    if (enableCarryForward) {
      const unused = Math.max(0, baseExemption - realizedGain);
      hvCarryForward = Math.min(1000, unused);
    }

    const bhExitCgt = computeExitCgt(bhBalance, bhBasis, baseExemption, cgtRate);
    const bhNet = bhBalance - bhExitCgt;

    const hvExitCgt = computeExitCgt(hvBalance, hvBasis, baseExemption, cgtRate);
    const hvNet = hvBalance - hvExitCgt;

    if (breakEvenYear === null && hvNet > bhNet) {
      breakEvenYear = y;
    }

    const d = (v: number) => deflate(v, y, base.inflationPct, base.useRealTerms);
    rows.push({
      year: y,
      contributed: d(contributed),
      buyHoldGross: d(bhBalance),
      buyHoldNet: d(bhNet),
      buyHoldExitCgt: d(bhExitCgt),
      harvestNet: d(hvNet),
      harvestExitCgt: d(hvExitCgt),
      harvestTobCumulative: d(hvTob),
      buyHoldTobCumulative: d(bhTob),
    });

    currentMonthly *= 1 + contribGrowth;
  }

  const last = rows[rows.length - 1]!;
  return {
    rows,
    finalContributed: last.contributed,
    buyHoldGross: last.buyHoldGross,
    buyHoldNet: last.buyHoldNet,
    buyHoldExitCgt: last.buyHoldExitCgt,
    buyHoldTobPaid: last.buyHoldTobCumulative,
    harvestNet: last.harvestNet,
    harvestExitCgt: last.harvestExitCgt,
    harvestTobPaid: last.harvestTobCumulative,
    harvestAdvantageEur: last.harvestNet - last.buyHoldNet,
    breakEvenYear,
  };
}

// ============================================================================
// 2. Full Decumulation Phase (After-Tax SWR & Belgian CGT)
// ============================================================================

export type WithdrawalMode = "fixed_net" | "swr_pct";

export interface DecumulationParams {
  accumulationYears: number;
  retirementYears: number;
  withdrawalMode: WithdrawalMode;
  targetMonthlyNetEur: number;
  swrPct: number;
  monthlyPensionEur: number;
  pensionStartYear: number;
}

export interface DecumulationYearRow {
  year: number;
  phase: "accumulation" | "retirement";
  portfolioBalance: number;
  annualNetWithdrawal: number;
  annualPension: number;
  totalNetMonthlyIncome: number;
  cgtPaidThisYear: number;
  tobPaidThisYear: number;
  cumulativeCgtPaid: number;
}

export interface DecumulationResult {
  rows: DecumulationYearRow[];
  fireDateBalance: number;
  depletionYear: number | null;
  endingBalance: number;
  totalCgtPaid: number;
  totalTobPaid: number;
  firstRetirementNetMonthly: number;
}

export function simulateDecumulation(
  base: FireBaseParams,
  decum: DecumulationParams
): DecumulationResult {
  const accYears = clamp(Math.round(decum.accumulationYears), 1, 45);
  const retYears = clamp(Math.round(decum.retirementYears), 1, 50);
  const totalYears = accYears + retYears;
  const monthlyRate = getNetMonthlyRate(base.expectedReturnPct, base.terPct);
  const tob = clamp(base.tobPct, 0, 5) / 100;
  const cgtRate = clamp(base.cgtRatePct, 0, 50) / 100;
  const exemption = Math.max(0, base.annualExemptionEur);
  const inf = Math.max(0, base.inflationPct) / 100;
  const contribGrowth = clamp(base.contributionGrowthPct, 0, 20) / 100;

  let balance = Math.max(0, base.initialCapitalEur);
  const startGain = clamp(base.initialUnrealizedGainEur, 0, balance);
  let basis = Math.max(0, balance - startGain);
  let currentMonthlyContrib = Math.max(0, base.monthlyContributionEur);

  let fireDateBalance = balance;
  let initialSwrAnnualGross = 0;
  let depletionYear: number | null = null;
  let cumulativeCgtPaid = 0;
  let totalTobPaid = 0;
  let firstRetirementNetMonthly = 0;

  const rows: DecumulationYearRow[] = [
    {
      year: 0,
      phase: "accumulation",
      portfolioBalance: balance,
      annualNetWithdrawal: 0,
      annualPension: 0,
      totalNetMonthlyIncome: 0,
      cgtPaidThisYear: 0,
      tobPaidThisYear: 0,
      cumulativeCgtPaid: 0,
    },
  ];

  for (let y = 1; y <= totalYears; y += 1) {
    const isRet = y > accYears;
    let cgtPaidThisYear = 0;
    let tobPaidThisYear = 0;
    let annualNetWithdrawal = 0;
    const annualPension =
      isRet && y >= decum.pensionStartYear
        ? Math.max(0, decum.monthlyPensionEur) * 12 * Math.pow(1 + inf, y)
        : 0;

    if (!isRet) {
      for (let m = 0; m < 12; m += 1) {
        const tobM = currentMonthlyContrib * tob;
        tobPaidThisYear += tobM;
        totalTobPaid += tobM;
        balance = (balance + currentMonthlyContrib - tobM) * (1 + monthlyRate);
        basis += currentMonthlyContrib;
      }
      currentMonthlyContrib *= 1 + contribGrowth;
      if (y === accYears) {
        fireDateBalance = balance;
        initialSwrAnnualGross = balance * (clamp(decum.swrPct, 0.5, 12) / 100);
      }
    } else {
      // Retirement year: grow monthly, withdraw annually/monthly
      for (let m = 0; m < 12; m += 1) {
        balance *= 1 + monthlyRate;
      }

      if (balance > 0) {
        // Desired annual net from portfolio (after pension)
        const inflationFactor = Math.pow(1 + inf, y);
        const desiredNetFromPortfolio =
          decum.withdrawalMode === "fixed_net"
            ? Math.max(0, decum.targetMonthlyNetEur * 12 * inflationFactor - annualPension)
            : Math.max(
                0,
                initialSwrAnnualGross * Math.pow(1 + inf, y - accYears - 1) - annualPension * 0
              );

        const gainRatio = balance > 0 ? Math.max(0, balance - basis) / balance : 0;

        // Solve for gross sale S such that net = S - S*tob - max(0, S*gainRatio - exemption)*cgtRate
        // Piecewise linear:
        // Case 1: S * gainRatio <= exemption -> net = S * (1 - tob)
        const maxTaxFreeSale = gainRatio > 1e-9 ? exemption / gainRatio : Infinity;
        let grossSale = 0;

        if (decum.withdrawalMode === "swr_pct") {
          grossSale = Math.min(balance, desiredNetFromPortfolio);
        } else {
          const netAtThreshold = maxTaxFreeSale * (1 - tob);
          if (desiredNetFromPortfolio <= netAtThreshold) {
            grossSale = desiredNetFromPortfolio / Math.max(0.01, 1 - tob);
          } else {
            // net = S*(1 - tob - gainRatio*cgtRate) + exemption*cgtRate
            const denom = Math.max(0.01, 1 - tob - gainRatio * cgtRate);
            grossSale = (desiredNetFromPortfolio - exemption * cgtRate) / denom;
          }
          grossSale = Math.min(balance, Math.max(0, grossSale));
        }

        const sellTob = grossSale * tob;
        const realizedGain = grossSale * gainRatio;
        const cgt = Math.max(0, realizedGain - exemption) * cgtRate;
        const netProceeds = Math.max(0, grossSale - sellTob - cgt);

        const basisSold = grossSale * (1 - gainRatio);
        balance = Math.max(0, balance - grossSale);
        basis = Math.max(0, basis - basisSold);

        cgtPaidThisYear = cgt;
        cumulativeCgtPaid += cgt;
        tobPaidThisYear = sellTob;
        totalTobPaid += sellTob;
        annualNetWithdrawal = netProceeds;

        if (balance <= 1 && depletionYear === null) {
          depletionYear = y;
        }
      } else if (depletionYear === null) {
        depletionYear = y;
      }
    }

    const d = (v: number) => deflate(v, y, base.inflationPct, base.useRealTerms);
    const totalNetMonthly = d((annualNetWithdrawal + annualPension) / 12);

    if (isRet && y === accYears + 1) {
      firstRetirementNetMonthly = totalNetMonthly;
    }

    rows.push({
      year: y,
      phase: isRet ? "retirement" : "accumulation",
      portfolioBalance: d(balance),
      annualNetWithdrawal: d(annualNetWithdrawal),
      annualPension: d(annualPension),
      totalNetMonthlyIncome: totalNetMonthly,
      cgtPaidThisYear: d(cgtPaidThisYear),
      tobPaidThisYear: d(tobPaidThisYear),
      cumulativeCgtPaid: d(cumulativeCgtPaid),
    });
  }

  const last = rows[rows.length - 1]!;
  return {
    rows,
    fireDateBalance: deflate(fireDateBalance, accYears, base.inflationPct, base.useRealTerms),
    depletionYear,
    endingBalance: last.portfolioBalance,
    totalCgtPaid: last.cumulativeCgtPaid,
    totalTobPaid: deflate(totalTobPaid, totalYears, base.inflationPct, base.useRealTerms),
    firstRetirementNetMonthly,
  };
}

// ============================================================================
// 3. Coast FIRE, Barista FIRE & Target Date Solver
// ============================================================================

export interface CoastParams {
  currentAge: number;
  targetRetirementAge: number;
  targetMonthlyNetEur: number;
  swrPct: number;
  baristaMonthlyContributionEur: number;
}

export interface CoastYearRow {
  age: number;
  year: number;
  fullFireNet: number;
  coastFireNet: number | null;
  baristaFireNet: number | null;
  targetCapital: number;
}

export interface CoastResult {
  rows: CoastYearRow[];
  targetCapitalEur: number;
  fullFireAge: number | null;
  coastFireAge: number | null;
  baristaFireAge: number | null;
}

function projectAfterTaxFromYear(
  startBalance: number,
  startBasis: number,
  fromYear: number,
  toYear: number,
  monthlyContrib: number,
  monthlyRate: number,
  tob: number,
  exemption: number,
  cgtRate: number
): number {
  let bal = startBalance;
  let bas = startBasis;
  for (let y = fromYear + 1; y <= toYear; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      bal = (bal + monthlyContrib * (1 - tob)) * (1 + monthlyRate);
      bas += monthlyContrib;
    }
  }
  return bal - computeExitCgt(bal, bas, exemption, cgtRate);
}

export function simulateCoastFire(base: FireBaseParams, coast: CoastParams): CoastResult {
  const currentAge = clamp(Math.round(coast.currentAge), 18, 80);
  const targetAge = clamp(Math.round(coast.targetRetirementAge), currentAge + 1, 90);
  const horizon = targetAge - currentAge;

  const monthlyRate = getNetMonthlyRate(base.expectedReturnPct, base.terPct);
  const tob = clamp(base.tobPct, 0, 5) / 100;
  const cgtRate = clamp(base.cgtRatePct, 0, 50) / 100;
  const exemption = Math.max(0, base.annualExemptionEur);
  const swr = clamp(coast.swrPct, 1, 10) / 100;
  const targetCapital = (Math.max(0, coast.targetMonthlyNetEur) * 12) / swr;

  let bal = Math.max(0, base.initialCapitalEur);
  const startGain = clamp(base.initialUnrealizedGainEur, 0, bal);
  let bas = Math.max(0, bal - startGain);

  const states: Array<{ year: number; age: number; bal: number; bas: number; net: number }> = [
    {
      year: 0,
      age: currentAge,
      bal,
      bas,
      net: bal - computeExitCgt(bal, bas, exemption, cgtRate),
    },
  ];

  let fullFireAge: number | null = states[0]!.net >= targetCapital ? currentAge : null;

  for (let y = 1; y <= horizon; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      bal = (bal + base.monthlyContributionEur * (1 - tob)) * (1 + monthlyRate);
      bas += base.monthlyContributionEur;
    }
    const net = bal - computeExitCgt(bal, bas, exemption, cgtRate);
    const age = currentAge + y;
    if (fullFireAge === null && net >= targetCapital) {
      fullFireAge = age;
    }
    states.push({ year: y, age, bal, bas, net });
  }

  // Find earliest year where stopping contributions still hits targetCapital at targetAge
  let coastYear: number | null = null;
  let baristaYear: number | null = null;

  for (const s of states) {
    const targetAtHorizon = base.useRealTerms
      ? targetCapital
      : targetCapital * Math.pow(1 + Math.max(0, base.inflationPct) / 100, horizon);

    if (coastYear === null) {
      const projectedCoast = projectAfterTaxFromYear(
        s.bal,
        s.bas,
        s.year,
        horizon,
        0,
        monthlyRate,
        tob,
        exemption,
        cgtRate
      );
      if (projectedCoast >= targetAtHorizon) {
        coastYear = s.year;
      }
    }

    if (baristaYear === null) {
      const projectedBarista = projectAfterTaxFromYear(
        s.bal,
        s.bas,
        s.year,
        horizon,
        Math.max(0, coast.baristaMonthlyContributionEur),
        monthlyRate,
        tob,
        exemption,
        cgtRate
      );
      if (projectedBarista >= targetAtHorizon) {
        baristaYear = s.year;
      }
    }
  }

  // Build Coast & Barista trajectories from their trigger years
  let cBal = coastYear !== null ? states[coastYear]!.bal : 0;
  const cBas = coastYear !== null ? states[coastYear]!.bas : 0;
  let bBal = baristaYear !== null ? states[baristaYear]!.bal : 0;
  let bBas = baristaYear !== null ? states[baristaYear]!.bas : 0;

  const rows: CoastYearRow[] = states.map((s) => {
    const infFactor = base.useRealTerms
      ? 1
      : Math.pow(1 + Math.max(0, base.inflationPct) / 100, s.year);

    let coastNet: number | null = null;
    if (coastYear !== null && s.year >= coastYear) {
      if (s.year > coastYear) {
        for (let m = 0; m < 12; m += 1) {
          cBal *= 1 + monthlyRate;
        }
      }
      coastNet = deflate(
        cBal - computeExitCgt(cBal, cBas, exemption, cgtRate),
        s.year,
        base.inflationPct,
        base.useRealTerms
      );
    }

    let baristaNet: number | null = null;
    if (baristaYear !== null && s.year >= baristaYear) {
      if (s.year > baristaYear) {
        for (let m = 0; m < 12; m += 1) {
          bBal =
            (bBal + Math.max(0, coast.baristaMonthlyContributionEur) * (1 - tob)) *
            (1 + monthlyRate);
          bBas += Math.max(0, coast.baristaMonthlyContributionEur);
        }
      }
      baristaNet = deflate(
        bBal - computeExitCgt(bBal, bBas, exemption, cgtRate),
        s.year,
        base.inflationPct,
        base.useRealTerms
      );
    }

    return {
      age: s.age,
      year: s.year,
      fullFireNet: deflate(s.net, s.year, base.inflationPct, base.useRealTerms),
      coastFireNet: coastNet,
      baristaFireNet: baristaNet,
      targetCapital: deflate(targetCapital * infFactor, s.year, base.inflationPct, base.useRealTerms),
    };
  });

  return {
    rows,
    targetCapitalEur: targetCapital,
    fullFireAge,
    coastFireAge: coastYear !== null ? currentAge + coastYear : null,
    baristaFireAge: baristaYear !== null ? currentAge + baristaYear : null,
  };
}

// ============================================================================
// 4. Belgian Wrapper & Strategy Comparison
// ============================================================================

export interface StrategyComparisonParams {
  horizonYears: number;
  dividendYieldPct: number;
  dividendExemptionEur: number;
}

export interface StrategyYearRow {
  year: number;
  accLowTobNet: number;
  accHighTobNet: number;
  distNet: number;
  harvestLowTobNet: number;
}

export interface StrategyBreakdown {
  id: string;
  grossEnd: number;
  tobPaid: number;
  dividendTaxPaid: number;
  exitCgt: number;
  netEnd: number;
}

export interface StrategyComparisonResult {
  rows: StrategyYearRow[];
  breakdown: StrategyBreakdown[];
}

export function simulateBelgianWrappers(
  base: FireBaseParams,
  params: StrategyComparisonParams
): StrategyComparisonResult {
  const horizon = clamp(Math.round(params.horizonYears), 1, 50);
  const cgtRate = clamp(base.cgtRatePct, 0, 50) / 100;
  const exemption = Math.max(0, base.annualExemptionEur);
  const contribGrowth = clamp(base.contributionGrowthPct, 0, 20) / 100;

  const divYield = clamp(params.dividendYieldPct, 0, 12) / 100;
  const divExemption = Math.max(0, params.dividendExemptionEur);
  const divTaxRate = 0.3;

  const totalReturn = base.expectedReturnPct / 100 - Math.max(0, base.terPct) / 100;
  const accMonthlyRate = Math.pow(1 + Math.max(-0.5, totalReturn), 1 / 12) - 1;
  const priceOnlyAnnual = Math.max(-0.5, totalReturn - divYield);
  const distMonthlyPriceRate = Math.pow(1 + priceOnlyAnnual, 1 / 12) - 1;

  const startBal = Math.max(0, base.initialCapitalEur);
  const startBas = Math.max(0, startBal - clamp(base.initialUnrealizedGainEur, 0, startBal));

  let bLow = startBal, basLow = startBas, tobLow = 0;
  let bHigh = startBal, basHigh = startBas, tobHigh = 0;
  let bDist = startBal, basDist = startBas, tobDist = 0, divTaxTotal = 0;

  const harvestSim = simulateAccumulation({ ...base, tobPct: 0.12 }, horizon, true);

  let monthly = Math.max(0, base.monthlyContributionEur);

  const rows: StrategyYearRow[] = [
    {
      year: 0,
      accLowTobNet: startBal - computeExitCgt(startBal, startBas, exemption, cgtRate),
      accHighTobNet: startBal - computeExitCgt(startBal, startBas, exemption, cgtRate),
      distNet: startBal - computeExitCgt(startBal, startBas, exemption, cgtRate),
      harvestLowTobNet: harvestSim.rows[0]!.harvestNet,
    },
  ];

  for (let y = 1; y <= horizon; y += 1) {
    for (let m = 0; m < 12; m += 1) {
      // 1. Accumulating 0.12% TOB
      tobLow += monthly * 0.0012;
      bLow = (bLow + monthly * (1 - 0.0012)) * (1 + accMonthlyRate);
      basLow += monthly;

      // 2. Belgian-registered Accumulating 1.32% TOB
      tobHigh += monthly * 0.0132;
      bHigh = (bHigh + monthly * (1 - 0.0132)) * (1 + accMonthlyRate);
      basHigh += monthly;

      // 3. Distributing ETF / Dividend Stocks (0.12% TOB, 30% RV above exemption)
      tobDist += monthly * 0.0012;
      bDist = (bDist + monthly * (1 - 0.0012)) * (1 + distMonthlyPriceRate);
      basDist += monthly;
    }

    // Annual dividend payout & reinvestment
    const grossDiv = bDist * divYield;
    const divTax = Math.max(0, grossDiv - divExemption) * divTaxRate;
    const netDiv = Math.max(0, grossDiv - divTax);
    const divReinvestTob = netDiv * 0.0012;
    divTaxTotal += divTax;
    tobDist += divReinvestTob;
    bDist += netDiv - divReinvestTob;
    basDist += netDiv;

    const d = (v: number) => deflate(v, y, base.inflationPct, base.useRealTerms);
    rows.push({
      year: y,
      accLowTobNet: d(bLow - computeExitCgt(bLow, basLow, exemption, cgtRate)),
      accHighTobNet: d(bHigh - computeExitCgt(bHigh, basHigh, exemption, cgtRate)),
      distNet: d(bDist - computeExitCgt(bDist, basDist, exemption, cgtRate)),
      harvestLowTobNet: harvestSim.rows[y]!.harvestNet,
    });

    monthly *= 1 + contribGrowth;
  }

  const dEnd = (v: number) => deflate(v, horizon, base.inflationPct, base.useRealTerms);
  const cgtLow = computeExitCgt(bLow, basLow, exemption, cgtRate);
  const cgtHigh = computeExitCgt(bHigh, basHigh, exemption, cgtRate);
  const cgtDist = computeExitCgt(bDist, basDist, exemption, cgtRate);

  const breakdown: StrategyBreakdown[] = [
    {
      id: "harvest_012",
      grossEnd: harvestSim.harvestNet + harvestSim.harvestExitCgt,
      tobPaid: harvestSim.harvestTobPaid,
      dividendTaxPaid: 0,
      exitCgt: harvestSim.harvestExitCgt,
      netEnd: harvestSim.harvestNet,
    },
    {
      id: "acc_012",
      grossEnd: dEnd(bLow),
      tobPaid: dEnd(tobLow),
      dividendTaxPaid: 0,
      exitCgt: dEnd(cgtLow),
      netEnd: dEnd(bLow - cgtLow),
    },
    {
      id: "acc_132",
      grossEnd: dEnd(bHigh),
      tobPaid: dEnd(tobHigh),
      dividendTaxPaid: 0,
      exitCgt: dEnd(cgtHigh),
      netEnd: dEnd(bHigh - cgtHigh),
    },
    {
      id: "dist_rv30",
      grossEnd: dEnd(bDist),
      tobPaid: dEnd(tobDist),
      dividendTaxPaid: dEnd(divTaxTotal),
      exitCgt: dEnd(cgtDist),
      netEnd: dEnd(bDist - cgtDist),
    },
  ];

  return { rows, breakdown };
}

// ============================================================================
// 5. Monte Carlo & Sequence-of-Returns Risk
// ============================================================================

export interface MonteCarloParams {
  accumulationYears: number;
  retirementYears: number;
  volatilityPct: number;
  targetMonthlyNetEur: number;
  simulations: number;
  seed: number;
}

export interface MonteCarloYearRow {
  year: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
}

export interface MonteCarloResult {
  rows: MonteCarloYearRow[];
  successRatePct: number;
  medianEndingBalance: number;
  p10EndingBalance: number;
  p90EndingBalance: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

export function simulateMonteCarlo(
  base: FireBaseParams,
  mc: MonteCarloParams
): MonteCarloResult {
  const accYears = clamp(Math.round(mc.accumulationYears), 1, 40);
  const retYears = clamp(Math.round(mc.retirementYears), 1, 45);
  const totalYears = accYears + retYears;
  const sims = clamp(Math.round(mc.simulations), 100, 1000);
  const meanAnnual = base.expectedReturnPct / 100 - Math.max(0, base.terPct) / 100;
  const vol = clamp(mc.volatilityPct, 1, 40) / 100;
  const tob = clamp(base.tobPct, 0, 5) / 100;
  const cgtRate = clamp(base.cgtRatePct, 0, 50) / 100;
  const exemption = Math.max(0, base.annualExemptionEur);
  const inf = Math.max(0, base.inflationPct) / 100;
  const contribGrowth = clamp(base.contributionGrowthPct, 0, 20) / 100;

  const rng = mulberry32(mc.seed);
  const yearBuckets: number[][] = Array.from({ length: totalYears + 1 }, () => []);
  let successes = 0;

  const startBal = Math.max(0, base.initialCapitalEur);
  const startBas = Math.max(0, startBal - clamp(base.initialUnrealizedGainEur, 0, startBal));

  for (let s = 0; s < sims; s += 1) {
    let bal = startBal;
    let bas = startBas;
    let monthly = Math.max(0, base.monthlyContributionEur);
    yearBuckets[0]!.push(bal);

    for (let y = 1; y <= totalYears; y += 1) {
      // Lognormal annual return so arithmetic mean ~ meanAnnual
      const drift = Math.log(1 + Math.max(-0.5, meanAnnual)) - 0.5 * vol * vol;
      const annualReturn = Math.exp(drift + vol * sampleStandardNormal(rng)) - 1;

      if (y <= accYears) {
        const annualContrib = monthly * 12;
        bal = (bal + annualContrib * (1 - tob)) * (1 + annualReturn);
        bas += annualContrib;
        monthly *= 1 + contribGrowth;
      } else {
        bal = bal * (1 + annualReturn);
        if (bal > 0) {
          const desiredNet = Math.max(0, mc.targetMonthlyNetEur) * 12 * Math.pow(1 + inf, y);
          const gainRatio = Math.max(0, bal - bas) / bal;
          const maxTaxFreeSale = gainRatio > 1e-9 ? exemption / gainRatio : Infinity;
          let grossSale = 0;
          if (desiredNet <= maxTaxFreeSale * (1 - tob)) {
            grossSale = desiredNet / Math.max(0.01, 1 - tob);
          } else {
            const denom = Math.max(0.01, 1 - tob - gainRatio * cgtRate);
            grossSale = (desiredNet - exemption * cgtRate) / denom;
          }
          grossSale = Math.min(bal, Math.max(0, grossSale));
          bas = Math.max(0, bas - grossSale * (1 - gainRatio));
          bal = Math.max(0, bal - grossSale);
        }
      }

      yearBuckets[y]!.push(deflate(bal, y, base.inflationPct, base.useRealTerms));
    }

    if (bal > 1) {
      successes += 1;
    }
  }

  const rows: MonteCarloYearRow[] = yearBuckets.map((bucket, y) => {
    const sorted = bucket.slice().sort((a, b) => a - b);
    return {
      year: y,
      p10: percentile(sorted, 0.1),
      p25: percentile(sorted, 0.25),
      p50: percentile(sorted, 0.5),
      p75: percentile(sorted, 0.75),
      p90: percentile(sorted, 0.9),
    };
  });

  const last = rows[rows.length - 1]!;
  return {
    rows,
    successRatePct: (successes / sims) * 100,
    medianEndingBalance: last.p50,
    p10EndingBalance: last.p10,
    p90EndingBalance: last.p90,
  };
}
