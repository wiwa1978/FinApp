import type { AssetType, TaxRegime } from "@product/contracts";

export const BELGIAN_DIVIDEND_EXEMPTION_EUR = 833;
export const BELGIAN_RV_RATE = 0.3;
export const BELGIAN_MAX_RECLAIMABLE_RV_EUR = 249.9;

export interface DividendEnginePayoutInput {
  id: string;
  accountId: string;
  accountName: string;
  taxRegime: TaxRegime;
  ownershipShare: number;
  isin: string;
  instrumentName: string;
  assetType: AssetType;
  payDate: string; // YYYY-MM-DD
  grossEur: number;
  foreignWithholdingEur: number;
  belgianRvEur: number;
  netEur: number;
  isExemptEligible: boolean;
}

export interface DividendHoldingProjectionInput {
  isin: string;
  name: string;
  assetType: AssetType;
  marketValueEur: number;
  costBasisEur: number;
  dividendYieldTtm: number | null;
}

export interface DividendSummaryResult {
  taxYear: number;
  totals: {
    grossEur: number;
    foreignWithholdingEur: number;
    belgianRvEur: number;
    netEur: number;
    expectedAnnualEur: number;
    expectedRemainingEur: number;
    dividendYieldPct: number;
    yieldOnCostPct: number;
  };
  monthly: Array<{
    month: number; // 1..12
    label: string;
    grossEur: number;
    netEur: number;
  }>;
  exemption: {
    capEur: number;
    maxReclaimableRvEur: number;
    eligibleGrossEur: number;
    exemptUsedEur: number;
    exemptRemainingEur: number;
    reclaimableRvEur: number;
    foreignUnwithheldRvDueEur: number;
    excludedEtfGrossEur: number;
  };
  perHolding: Array<{
    isin: string;
    name: string;
    assetType: AssetType;
    isAccumulating: boolean;
    grossReceivedEur: number;
    netReceivedEur: number;
    projectedAnnualEur: number;
    yieldPct: number;
  }>;
  payouts: Array<
    DividendEnginePayoutInput & {
      attributedGrossEur: number;
      attributedForeignWithholdingEur: number;
      attributedBelgianRvEur: number;
      attributedNetEur: number;
    }
  >;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mrt",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Dec",
];

export function computeDividendSummary(params: {
  taxYear: number;
  payouts: DividendEnginePayoutInput[];
  holdings: DividendHoldingProjectionInput[];
}): DividendSummaryResult {
  const { taxYear, payouts, holdings } = params;
  const yearPrefix = `${taxYear}-`;
  const yearPayouts = payouts
    .filter((p) => p.payDate.startsWith(yearPrefix))
    .map((p) => ({
      ...p,
      attributedGrossEur: round2(p.grossEur * p.ownershipShare),
      attributedForeignWithholdingEur: round2(
        p.foreignWithholdingEur * p.ownershipShare
      ),
      attributedBelgianRvEur: round2(p.belgianRvEur * p.ownershipShare),
      attributedNetEur: round2(p.netEur * p.ownershipShare),
    }));

  let grossEur = 0;
  let foreignWithholdingEur = 0;
  let belgianRvEur = 0;
  let netEur = 0;

  let eligibleGrossEur = 0;
  let eligibleBelgianRvWithheldEur = 0;
  let foreignUnwithheldTaxableBaseEur = 0;
  let excludedEtfGrossEur = 0;

  const monthly = MONTH_LABELS.map((label, idx) => ({
    month: idx + 1,
    label,
    grossEur: 0,
    netEur: 0,
  }));

  const receivedByIsin = new Map<string, { gross: number; net: number }>();

  for (const p of yearPayouts) {
    grossEur += p.attributedGrossEur;
    foreignWithholdingEur += p.attributedForeignWithholdingEur;
    belgianRvEur += p.attributedBelgianRvEur;
    netEur += p.attributedNetEur;

    const monthIdx = Number(p.payDate.slice(5, 7)) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      monthly[monthIdx]!.grossEur = round2(
        monthly[monthIdx]!.grossEur + p.attributedGrossEur
      );
      monthly[monthIdx]!.netEur = round2(
        monthly[monthIdx]!.netEur + p.attributedNetEur
      );
    }

    const prev = receivedByIsin.get(p.isin) ?? { gross: 0, net: 0 };
    prev.gross += p.attributedGrossEur;
    prev.net += p.attributedNetEur;
    receivedByIsin.set(p.isin, prev);

    // Belgian €833 exemption applies to net-of-foreign-tax dividends from individual equities
    const netAfterForeign = Math.max(
      0,
      p.attributedGrossEur - p.attributedForeignWithholdingEur
    );
    if (p.isExemptEligible) {
      eligibleGrossEur += netAfterForeign;
      eligibleBelgianRvWithheldEur += p.attributedBelgianRvEur;
    } else if (p.assetType.startsWith("ETF") || p.assetType === "FUND") {
      excludedEtfGrossEur += p.attributedGrossEur;
    }

    if (p.taxRegime === "FOREIGN" && p.attributedBelgianRvEur === 0) {
      foreignUnwithheldTaxableBaseEur += netAfterForeign;
    }
  }

  const exemptUsedEur = round2(
    Math.min(BELGIAN_DIVIDEND_EXEMPTION_EUR, eligibleGrossEur)
  );
  const exemptRemainingEur = round2(
    Math.max(0, BELGIAN_DIVIDEND_EXEMPTION_EUR - exemptUsedEur)
  );
  const reclaimableRvEur = round2(
    Math.min(
      BELGIAN_MAX_RECLAIMABLE_RV_EUR,
      eligibleBelgianRvWithheldEur,
      exemptUsedEur * BELGIAN_RV_RATE
    )
  );

  // If user has foreign unwithheld dividends exceeding remaining exemption, 30% RV is due on Tax-on-Web
  const taxableForeignAfterExemption = Math.max(
    0,
    foreignUnwithheldTaxableBaseEur -
      Math.max(0, BELGIAN_DIVIDEND_EXEMPTION_EUR - eligibleBelgianRvWithheldEur / BELGIAN_RV_RATE)
  );
  const foreignUnwithheldRvDueEur = round2(
    taxableForeignAfterExemption * BELGIAN_RV_RATE
  );

  // Holdings yield & projected annual dividends
  const totalMarketValueEur = holdings.reduce(
    (s, h) => s + h.marketValueEur,
    0
  );
  const totalCostBasisEur = holdings.reduce((s, h) => s + h.costBasisEur, 0);

  let expectedAnnualEur = 0;
  const perHolding = holdings.map((h) => {
    const isAccumulating =
      h.assetType === "ETF_ACC_NON_BE" || h.assetType === "ETF_ACC_BE";
    const projected =
      !isAccumulating && h.dividendYieldTtm != null && h.dividendYieldTtm > 0
        ? round2(h.marketValueEur * h.dividendYieldTtm)
        : 0;
    expectedAnnualEur += projected;
    const rec = receivedByIsin.get(h.isin) ?? { gross: 0, net: 0 };
    return {
      isin: h.isin,
      name: h.name,
      assetType: h.assetType,
      isAccumulating,
      grossReceivedEur: round2(rec.gross),
      netReceivedEur: round2(rec.net),
      projectedAnnualEur: projected,
      yieldPct:
        h.marketValueEur > 0
          ? round2(((rec.gross > 0 ? rec.gross : projected) / h.marketValueEur) * 100)
          : 0,
    };
  });

  expectedAnnualEur = round2(expectedAnnualEur);
  const expectedRemainingEur = round2(Math.max(0, expectedAnnualEur - grossEur));
  const annualBasisForYield = Math.max(grossEur, expectedAnnualEur);

  return {
    taxYear,
    totals: {
      grossEur: round2(grossEur),
      foreignWithholdingEur: round2(foreignWithholdingEur),
      belgianRvEur: round2(belgianRvEur),
      netEur: round2(netEur),
      expectedAnnualEur,
      expectedRemainingEur,
      dividendYieldPct:
        totalMarketValueEur > 0
          ? round2((annualBasisForYield / totalMarketValueEur) * 100)
          : 0,
      yieldOnCostPct:
        totalCostBasisEur > 0
          ? round2((annualBasisForYield / totalCostBasisEur) * 100)
          : 0,
    },
    monthly,
    exemption: {
      capEur: BELGIAN_DIVIDEND_EXEMPTION_EUR,
      maxReclaimableRvEur: BELGIAN_MAX_RECLAIMABLE_RV_EUR,
      eligibleGrossEur: round2(eligibleGrossEur),
      exemptUsedEur,
      exemptRemainingEur,
      reclaimableRvEur,
      foreignUnwithheldRvDueEur,
      excludedEtfGrossEur: round2(excludedEtfGrossEur),
    },
    perHolding: perHolding.sort(
      (a, b) =>
        b.grossReceivedEur +
        b.projectedAnnualEur -
        (a.grossReceivedEur + a.projectedAnnualEur)
    ),
    payouts: yearPayouts.sort((a, b) => b.payDate.localeCompare(a.payDate)),
  };
}
