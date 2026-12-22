export type BrokerType = "DEGIRO" | "SAXO" | "BOLERO" | "FIDELITY" | "MANUAL";
export type TaxRegime = "OPT_IN" | "OPT_OUT" | "FOREIGN";
export type AssetType =
  | "STOCK"
  | "ETF_DIST"
  | "ETF_ACC_NON_BE"
  | "ETF_ACC_BE"
  | "BOND"
  | "COMMODITY"
  | "FUND"
  | "CRYPTO"
  | "OTHER";
export type TransactionType =
  | "BUY"
  | "SELL"
  | "SPLIT"
  | "TRANSFER_IN"
  | "TRANSFER_OUT";

export interface BrokerFeeSchedule {
  commissionFixedEur: number;
  commissionPercent: number;
  commissionMinEur: number;
  commissionMaxEur: number | null;
  fxFeePercent: number;
  handlingFeeEur: number;
}

export const DEFAULT_BROKER_FEE_SCHEDULES: Record<BrokerType, BrokerFeeSchedule> = {
  DEGIRO: {
    commissionFixedEur: 2.0,
    commissionPercent: 0,
    commissionMinEur: 0,
    commissionMaxEur: null,
    fxFeePercent: 0.0025,
    handlingFeeEur: 1.0,
  },
  SAXO: {
    commissionFixedEur: 0,
    commissionPercent: 0.0008,
    commissionMinEur: 2.0,
    commissionMaxEur: null,
    fxFeePercent: 0.0025,
    handlingFeeEur: 0,
  },
  BOLERO: {
    commissionFixedEur: 7.5,
    commissionPercent: 0,
    commissionMinEur: 7.5,
    commissionMaxEur: null,
    fxFeePercent: 0.005,
    handlingFeeEur: 0,
  },
  FIDELITY: {
    commissionFixedEur: 0,
    commissionPercent: 0,
    commissionMinEur: 0,
    commissionMaxEur: null,
    fxFeePercent: 0,
    handlingFeeEur: 0,
  },
  MANUAL: {
    commissionFixedEur: 0,
    commissionPercent: 0,
    commissionMinEur: 0,
    commissionMaxEur: null,
    fxFeePercent: 0,
    handlingFeeEur: 0,
  },
};

export const DEFAULT_BROKER_TAX_REGIME: Record<BrokerType, TaxRegime> = {
  DEGIRO: "FOREIGN",
  SAXO: "OPT_IN",
  BOLERO: "OPT_IN",
  FIDELITY: "FOREIGN",
  MANUAL: "FOREIGN",
};

export interface TobRule {
  rate: number;
  capEur: number;
}

export const TOB_DEFAULTS: Record<AssetType, TobRule> = {
  STOCK: { rate: 0.0035, capEur: 1600 },
  ETF_DIST: { rate: 0.0012, capEur: 1300 },
  ETF_ACC_NON_BE: { rate: 0.0012, capEur: 1300 },
  ETF_ACC_BE: { rate: 0.0132, capEur: 4000 },
  BOND: { rate: 0.0012, capEur: 1300 },
  COMMODITY: { rate: 0.0012, capEur: 1300 },
  FUND: { rate: 0.0012, capEur: 1300 },
  CRYPTO: { rate: 0, capEur: 0 },
  OTHER: { rate: 0.0035, capEur: 1600 },
};
