import billingConfig from "./product-billing.json";
import { compileProductBilling, type FeatureRegistration } from "./billing-config";

export const productFeatureEndpoints = [
  { key: "finapp.access", endpoints: [] },
  { key: "finapp.portfolio.core", endpoints: [] },
  { key: "finapp.portfolio.analytics", endpoints: [] },
  { key: "finapp.taxes", endpoints: [] },
  { key: "finapp.banking", endpoints: [] },
  { key: "finapp.markets.basic", endpoints: [] },
  { key: "finapp.screener", endpoints: [] },
  { key: "finapp.optimizer", endpoints: [] },
  { key: "finapp.calculators.basic", endpoints: [] },
  { key: "finapp.calculators.dividend", endpoints: [] },
  { key: "finapp.calculators.advanced", endpoints: [] },
] as const satisfies readonly FeatureRegistration[];

export const productBilling = compileProductBilling(billingConfig, productFeatureEndpoints);
export const productFeatures = productBilling.features;
