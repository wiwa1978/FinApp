export type AssetClass = "cash" | "bond" | "etf" | "commodity" | "crypto";

export interface BenchmarkOption {
  id: string;
  assetClass: AssetClass;
  labelEn: string;
  labelNl: string;
  defaultReturnPct: number;
  defaultTerPct: number;
  defaultTobPct: number;
}

export const ASSET_BENCHMARKS: readonly BenchmarkOption[] = [
  // Cash
  {
    id: "regulated_savings",
    assetClass: "cash",
    labelEn: "Regulated Savings (15% RV > €1,020)",
    labelNl: "Gereglementeerde spaarrekening (15% RV > €1.020)",
    defaultReturnPct: 2.5,
    defaultTerPct: 0,
    defaultTobPct: 0,
  },
  {
    id: "term_deposit",
    assetClass: "cash",
    labelEn: "Term Deposit / High-Yield (30% RV)",
    labelNl: "Termijnrekening (30% RV)",
    defaultReturnPct: 3.2,
    defaultTerPct: 0,
    defaultTobPct: 0,
  },
  // Bonds / Obligations
  {
    id: "be_olo",
    assetClass: "bond",
    labelEn: "Belgian Staatsbon / OLO (30% RV)",
    labelNl: "Belgische Staatsbon / OLO (30% RV)",
    defaultReturnPct: 3.1,
    defaultTerPct: 0,
    defaultTobPct: 0.12,
  },
  {
    id: "zero_coupon_bond",
    assetClass: "bond",
    labelEn: "Zero-Coupon / Below-Par Bond (0% RV)",
    labelNl: "Nulcoupon / Onder pari obligatie (0% RV)",
    defaultReturnPct: 3.0,
    defaultTerPct: 0,
    defaultTobPct: 0.12,
  },
  {
    id: "bond_etf_reynders",
    assetClass: "bond",
    labelEn: "Bond ETF (>10% FI · 30% Reynders)",
    labelNl: "Obligatie-ETF (>10% · 30% Reynders)",
    defaultReturnPct: 3.6,
    defaultTerPct: 0.15,
    defaultTobPct: 0.12,
  },
  {
    id: "corp_ig_bond",
    assetClass: "bond",
    labelEn: "Corporate IG Bonds (30% RV)",
    labelNl: "Bedrijfsobligaties IG (30% RV)",
    defaultReturnPct: 4.2,
    defaultTerPct: 0.2,
    defaultTobPct: 0.12,
  },
  // Commodities / Grondstoffen
  {
    id: "physical_gold",
    assetClass: "commodity",
    labelEn: "Physical Gold (0% TOB · 0% VAT)",
    labelNl: "Fysiek goud (0% TOB · 0% btw)",
    defaultReturnPct: 6.5,
    defaultTerPct: 0,
    defaultTobPct: 0,
  },
  {
    id: "gold_etc",
    assetClass: "commodity",
    labelEn: "Gold ETC (Xetra-Gold / EGLN)",
    labelNl: "Goud-ETC (Xetra-Gold / EGLN)",
    defaultReturnPct: 6.5,
    defaultTerPct: 0.12,
    defaultTobPct: 0.12,
  },
  {
    id: "silver_etc",
    assetClass: "commodity",
    labelEn: "Silver ETC",
    labelNl: "Zilver-ETC",
    defaultReturnPct: 7.5,
    defaultTerPct: 0.25,
    defaultTobPct: 0.12,
  },
  {
    id: "broad_commodities",
    assetClass: "commodity",
    labelEn: "Broad Commodities (BCOM ETF)",
    labelNl: "Brede grondstoffen (BCOM ETF)",
    defaultReturnPct: 5.5,
    defaultTerPct: 0.3,
    defaultTobPct: 0.12,
  },
  // ETFs
  {
    id: "msci_world",
    assetClass: "etf",
    labelEn: "MSCI World (IWDA / SWRD)",
    labelNl: "MSCI World (IWDA / SWRD)",
    defaultReturnPct: 8.0,
    defaultTerPct: 0.19,
    defaultTobPct: 0.12,
  },
  {
    id: "sp500",
    assetClass: "etf",
    labelEn: "S&P 500 (CSPX / VUAA)",
    labelNl: "S&P 500 (CSPX / VUAA)",
    defaultReturnPct: 9.5,
    defaultTerPct: 0.07,
    defaultTobPct: 0.12,
  },
  {
    id: "msci_acwi",
    assetClass: "etf",
    labelEn: "MSCI ACWI / FTSE All-World (VWCE)",
    labelNl: "MSCI ACWI / FTSE All-World (VWCE)",
    defaultReturnPct: 7.8,
    defaultTerPct: 0.22,
    defaultTobPct: 1.32,
  },
  {
    id: "nasdaq100",
    assetClass: "etf",
    labelEn: "Nasdaq 100",
    labelNl: "Nasdaq 100",
    defaultReturnPct: 11.0,
    defaultTerPct: 0.3,
    defaultTobPct: 0.12,
  },
  {
    id: "bel20",
    assetClass: "etf",
    labelEn: "BEL 20",
    labelNl: "BEL 20",
    defaultReturnPct: 6.0,
    defaultTerPct: 0.3,
    defaultTobPct: 0.12,
  },
  // Crypto
  {
    id: "btc",
    assetClass: "crypto",
    labelEn: "Bitcoin (BTC)",
    labelNl: "Bitcoin (BTC)",
    defaultReturnPct: 15.0,
    defaultTerPct: 0,
    defaultTobPct: 0,
  },
  {
    id: "eth",
    assetClass: "crypto",
    labelEn: "Ethereum (ETH)",
    labelNl: "Ethereum (ETH)",
    defaultReturnPct: 16.0,
    defaultTerPct: 0,
    defaultTobPct: 0,
  },
  {
    id: "crypto_basket",
    assetClass: "crypto",
    labelEn: "Diversified Crypto Basket",
    labelNl: "Gespreide Crypto-korf",
    defaultReturnPct: 13.5,
    defaultTerPct: 0.5,
    defaultTobPct: 0,
  },
];

export type ComparisonBenchmarkId =
  | "msci_world"
  | "sp500"
  | "classic_60_40"
  | "bel20"
  | "cash_only";

export const COMPARISON_BENCHMARKS: ReadonlyArray<{
  id: ComparisonBenchmarkId;
  labelEn: string;
  labelNl: string;
  returnPct: number;
  terPct: number;
  tobPct: number;
  isCash?: boolean;
}> = [
  {
    id: "msci_world",
    labelEn: "100% MSCI World (after tax)",
    labelNl: "100% MSCI World (netto)",
    returnPct: 8.0,
    terPct: 0.19,
    tobPct: 0.12,
  },
  {
    id: "sp500",
    labelEn: "100% S&P 500 (after tax)",
    labelNl: "100% S&P 500 (netto)",
    returnPct: 9.5,
    terPct: 0.07,
    tobPct: 0.12,
  },
  {
    id: "classic_60_40",
    labelEn: "60/40 World ETF & Bonds",
    labelNl: "60/40 Wereld-ETF & Obligaties",
    returnPct: 6.2,
    terPct: 0.18,
    tobPct: 0.12,
  },
  {
    id: "bel20",
    labelEn: "100% BEL 20 (after tax)",
    labelNl: "100% BEL 20 (netto)",
    returnPct: 6.0,
    terPct: 0.3,
    tobPct: 0.12,
  },
  {
    id: "cash_only",
    labelEn: "100% Savings Account",
    labelNl: "100% Spaarrekening",
    returnPct: 2.5,
    terPct: 0,
    tobPct: 0,
    isCash: true,
  },
];

export interface AssetBucketConfig {
  id: string;
  label: string;
  assetClass: AssetClass;
  benchmarkId: string;
  weightPct: number;
  annualReturnPct: number;
  terPct: number;
  tobPct: number;
  cryptoTaxRatePct?: 10 | 33;
  commodityTaxRatePct?: 0 | 10;
}

export interface AllocationSimParams {
  totalCashEur: number;
  monthlyContributionEur: number;
  horizonYears: number;
  inflationPct: number;
  useRealTerms: boolean;
  rebalanceAnnually: boolean;
  comparisonBenchmarkId: ComparisonBenchmarkId;
  buckets: AssetBucketConfig[];
}

export interface AllocationYearRow {
  year: number;
  cashNet: number;
  bondNet: number;
  etfNet: number;
  commodityNet: number;
  cryptoNet: number;
  totalNet: number;
  contributed: number;
  benchmarkNet: number;
}

export interface BucketOutcome {
  id: string;
  label: string;
  assetClass: AssetClass;
  initialEur: number;
  initialPct: number;
  endGrossEur: number;
  tobPaidEur: number;
  incomeTaxPaidEur: number;
  exitCgtEur: number;
  endNetEur: number;
  endPct: number;
}

export interface AllocationSimResult {
  rows: AllocationYearRow[];
  bucketOutcomes: BucketOutcome[];
  totalContributed: number;
  totalGrossEnd: number;
  totalNetEnd: number;
  totalTobPaid: number;
  totalIncomeTaxPaid: number;
  totalExitCgtPaid: number;
  benchmarkNetEnd: number;
  vsBenchmarkEur: number;
}

function deflate(val: number, year: number, infPct: number, useReal: boolean): number {
  if (!useReal || year <= 0) return val;
  return val / Math.pow(1 + Math.max(0, infPct) / 100, year);
}

export function simulateMultiAsset(params: AllocationSimParams): AllocationSimResult {
  const horizon = Math.min(50, Math.max(1, Math.round(params.horizonYears || 1)));
  const totalStart = Math.max(0, params.totalCashEur || 0);
  const monthlyTotal = Math.max(0, params.monthlyContributionEur || 0);

  const rawWeightSum = params.buckets.reduce((acc, b) => acc + Math.max(0, b.weightPct), 0);
  const normDivisor = rawWeightSum > 0 ? rawWeightSum : 1;

  interface BucketState {
    cfg: AssetBucketConfig;
    weight: number;
    balance: number;
    basis: number;
    tobPaid: number;
    incomeTaxPaid: number;
  }

  const states: BucketState[] = params.buckets.map((cfg) => {
    const w = Math.max(0, cfg.weightPct) / normDivisor;
    const initialGross = totalStart * w;
    const tob = Math.max(0, cfg.tobPct) / 100;
    const buyTob = initialGross * tob;
    return {
      cfg,
      weight: w,
      balance: Math.max(0, initialGross - buyTob),
      basis: initialGross,
      tobPaid: buyTob,
      incomeTaxPaid: 0,
    };
  });

  // Comparison benchmark state
  const bench =
    COMPARISON_BENCHMARKS.find((b) => b.id === params.comparisonBenchmarkId) ??
    COMPARISON_BENCHMARKS[0]!;
  let benchBal = totalStart * (1 - bench.tobPct / 100);
  let benchBas = totalStart;
  const benchNetAnnual = Math.max(-0.5, bench.returnPct / 100 - bench.terPct / 100);
  const benchMonthlyRate = Math.pow(1 + benchNetAnnual, 1 / 12) - 1;

  let contributed = totalStart;

  const computeBucketExitCgt = (st: BucketState, totalGainRatioWeight: number): number => {
    if (st.cfg.assetClass === "cash") {
      return 0;
    }
    if (st.cfg.assetClass === "bond") {
      if (st.cfg.benchmarkId === "bond_etf_reynders") {
        // 30% Reynders tax on fixed-income fund gain
        return Math.max(0, st.balance - st.basis) * 0.3;
      }
      return 0; // Individual coupon / zero-coupon bonds held to maturity
    }
    const gain = Math.max(0, st.balance - st.basis);
    const rate =
      st.cfg.assetClass === "crypto"
        ? (st.cfg.cryptoTaxRatePct ?? 10) / 100
        : st.cfg.assetClass === "commodity"
          ? (st.cfg.commodityTaxRatePct ?? 10) / 100
          : 0.1;
    // Share the €10,000 annual CGT exemption proportionally across CGT-liable buckets
    const allocatedExemption = 10_000 * totalGainRatioWeight;
    return Math.max(0, gain - allocatedExemption) * rate;
  };

  const cgtLiableBuckets = states.filter(
    (s) =>
      s.cfg.assetClass === "etf" ||
      s.cfg.assetClass === "crypto" ||
      (s.cfg.assetClass === "commodity" && (s.cfg.commodityTaxRatePct ?? 10) > 0)
  );
  const cgtWeightSum = cgtLiableBuckets.reduce((acc, s) => acc + s.weight, 0) || 1;

  const snapshotRow = (year: number): AllocationYearRow => {
    let cashNet = 0;
    let bondNet = 0;
    let etfNet = 0;
    let commodityNet = 0;
    let cryptoNet = 0;

    for (const st of states) {
      const isCgtLiable =
        st.cfg.assetClass === "etf" ||
        st.cfg.assetClass === "crypto" ||
        (st.cfg.assetClass === "commodity" && (st.cfg.commodityTaxRatePct ?? 10) > 0);
      const exShare = isCgtLiable ? st.weight / cgtWeightSum : 0;
      const net = st.balance - computeBucketExitCgt(st, exShare);
      if (st.cfg.assetClass === "cash") cashNet += net;
      else if (st.cfg.assetClass === "bond") bondNet += net;
      else if (st.cfg.assetClass === "etf") etfNet += net;
      else if (st.cfg.assetClass === "commodity") commodityNet += net;
      else cryptoNet += net;
    }

    const d = (v: number) => deflate(v, year, params.inflationPct, params.useRealTerms);
    const benchCgt = bench.isCash
      ? 0
      : Math.max(0, Math.max(0, benchBal - benchBas) - 10_000) * 0.1;

    return {
      year,
      cashNet: d(cashNet),
      bondNet: d(bondNet),
      etfNet: d(etfNet),
      commodityNet: d(commodityNet),
      cryptoNet: d(cryptoNet),
      totalNet: d(cashNet + bondNet + etfNet + commodityNet + cryptoNet),
      contributed: d(contributed),
      benchmarkNet: d(benchBal - benchCgt),
    };
  };

  const rows: AllocationYearRow[] = [snapshotRow(0)];

  for (let y = 1; y <= horizon; y += 1) {
    // Monthly contributions & compounding
    for (let m = 0; m < 12; m += 1) {
      contributed += monthlyTotal;

      // Benchmark
      benchBal = (benchBal + monthlyTotal * (1 - bench.tobPct / 100)) * (1 + benchMonthlyRate);
      benchBas += monthlyTotal;

      for (const st of states) {
        const contrib = monthlyTotal * st.weight;
        const tob = Math.max(0, st.cfg.tobPct) / 100;
        const buyTob = contrib * tob;
        st.tobPaid += buyTob;
        st.basis += contrib;

        if (
          st.cfg.assetClass === "cash" ||
          (st.cfg.assetClass === "bond" &&
            st.cfg.benchmarkId !== "bond_etf_reynders" &&
            st.cfg.benchmarkId !== "zero_coupon_bond")
        ) {
          // Coupon/interest settled annually below; add contributions
          st.balance += contrib - buyTob;
        } else {
          const netAnnual = Math.max(
            -0.8,
            st.cfg.annualReturnPct / 100 - Math.max(0, st.cfg.terPct) / 100
          );
          const monthlyRate = Math.pow(1 + netAnnual, 1 / 12) - 1;
          st.balance = (st.balance + contrib - buyTob) * (1 + monthlyRate);
        }
      }
    }

    // Annual interest / coupon RV for cash & coupon bonds
    for (const st of states) {
      if (st.cfg.assetClass === "cash") {
        const grossInterest = st.balance * Math.max(0, st.cfg.annualReturnPct / 100);
        const isRegulated = st.cfg.benchmarkId === "regulated_savings";
        const tax = isRegulated
          ? Math.max(0, grossInterest - 1020) * 0.15
          : grossInterest * 0.3;
        st.incomeTaxPaid += tax;
        st.balance += Math.max(0, grossInterest - tax);
        st.basis += Math.max(0, grossInterest - tax);
      } else if (
        st.cfg.assetClass === "bond" &&
        st.cfg.benchmarkId !== "bond_etf_reynders" &&
        st.cfg.benchmarkId !== "zero_coupon_bond"
      ) {
        const netYield = Math.max(
          0,
          st.cfg.annualReturnPct / 100 - Math.max(0, st.cfg.terPct) / 100
        );
        const grossCoupon = st.balance * netYield;
        const tax = grossCoupon * 0.3;
        st.incomeTaxPaid += tax;
        st.balance += Math.max(0, grossCoupon - tax);
        st.basis += Math.max(0, grossCoupon - tax);
      }
    }

    // Optional annual rebalancing
    if (params.rebalanceAnnually && states.length > 1) {
      const totalBal = states.reduce((acc, s) => acc + s.balance, 0);
      if (totalBal > 0) {
        for (const st of states) {
          const targetBal = totalBal * st.weight;
          const diff = targetBal - st.balance;
          const tob = Math.max(0, st.cfg.tobPct) / 100;
          const tradeTob = Math.abs(diff) * tob;
          st.tobPaid += tradeTob;
          st.balance = Math.max(0, targetBal - tradeTob);
          if (diff > 0) {
            st.basis += diff;
          } else if (st.balance > 0) {
            const sellRatio = Math.min(1, Math.abs(diff) / (st.balance + Math.abs(diff)));
            st.basis = Math.max(0, st.basis * (1 - sellRatio));
          }
        }
      }
    }

    rows.push(snapshotRow(y));
  }

  const dEnd = (v: number) => deflate(v, horizon, params.inflationPct, params.useRealTerms);
  const rawTotalNetEnd = states.reduce((acc, st) => {
    const isCgtLiable =
      st.cfg.assetClass === "etf" ||
      st.cfg.assetClass === "crypto" ||
      (st.cfg.assetClass === "commodity" && (st.cfg.commodityTaxRatePct ?? 10) > 0);
    const exShare = isCgtLiable ? st.weight / cgtWeightSum : 0;
    return acc + (st.balance - computeBucketExitCgt(st, exShare));
  }, 0);

  const bucketOutcomes: BucketOutcome[] = states.map((st) => {
    const isCgtLiable =
      st.cfg.assetClass === "etf" ||
      st.cfg.assetClass === "crypto" ||
      (st.cfg.assetClass === "commodity" && (st.cfg.commodityTaxRatePct ?? 10) > 0);
    const exShare = isCgtLiable ? st.weight / cgtWeightSum : 0;
    const exitCgt = computeBucketExitCgt(st, exShare);
    const netEnd = st.balance - exitCgt;
    return {
      id: st.cfg.id,
      label: st.cfg.label,
      assetClass: st.cfg.assetClass,
      initialEur: totalStart * st.weight,
      initialPct: st.weight * 100,
      endGrossEur: dEnd(st.balance),
      tobPaidEur: dEnd(st.tobPaid),
      incomeTaxPaidEur: dEnd(st.incomeTaxPaid),
      exitCgtEur: dEnd(exitCgt),
      endNetEur: dEnd(netEnd),
      endPct: rawTotalNetEnd > 0 ? (netEnd / rawTotalNetEnd) * 100 : 0,
    };
  });

  const lastRow = rows[rows.length - 1]!;
  return {
    rows,
    bucketOutcomes,
    totalContributed: lastRow.contributed,
    totalGrossEnd: bucketOutcomes.reduce((a, b) => a + b.endGrossEur, 0),
    totalNetEnd: lastRow.totalNet,
    totalTobPaid: bucketOutcomes.reduce((a, b) => a + b.tobPaidEur, 0),
    totalIncomeTaxPaid: bucketOutcomes.reduce((a, b) => a + b.incomeTaxPaidEur, 0),
    totalExitCgtPaid: bucketOutcomes.reduce((a, b) => a + b.exitCgtEur, 0),
    benchmarkNetEnd: lastRow.benchmarkNet,
    vsBenchmarkEur: lastRow.totalNet - lastRow.benchmarkNet,
  };
}
