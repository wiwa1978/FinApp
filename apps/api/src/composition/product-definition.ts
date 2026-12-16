import type { PlatformProductDefinition } from "@platform/module-contracts";
import { platformSchema } from "@platform/platform-db";
import { productSchema } from "@product/db";
import { productBilling } from "./product-features";

export const productApplicationSchema = { ...platformSchema, ...productSchema };
export const productCatalog = productBilling.catalog;
export const productDefinition = {
  id: "finapp",
  displayName: "MeerwaardeBelasting",
  billing: productBilling.billing,
  capabilities: productCatalog.capabilities,
} as const satisfies PlatformProductDefinition;
