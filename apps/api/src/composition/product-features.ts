import billingConfig from "./product-billing.json";
import { compileProductBilling, type FeatureRegistration } from "./billing-config";

export const productFeatureEndpoints = [
  { key: "finapp.access", endpoints: [] },
] as const satisfies readonly FeatureRegistration[];
export const productBilling = compileProductBilling(billingConfig, productFeatureEndpoints);
export const productFeatures = productBilling.features;
