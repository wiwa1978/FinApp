import { vi } from "vitest";

// Payment regressions use synthetic offers; the starter catalog stays disabled.
vi.mock("../../src/composition/product-billing.json", async () => ({
  default: (await import("./billing-catalog.json")).default,
}));

vi.mock("../../src/composition/product-features", async () => {
  const catalog = (await import("./billing-catalog.json")).default;
  const { compileProductBilling } = await import("../../src/composition/billing-config");
  const productFeatureEndpoints = [
    { key: "notes.read", endpoints: ["GET /api/v1/notes"] },
    { key: "notes.preview", endpoints: ["POST /api/v1/notes/preview"] },
    { key: "notes.export", endpoints: ["POST /api/v1/notes/export"] },
  ] as const;
  const productBilling = compileProductBilling(catalog, productFeatureEndpoints);
  return {
    productFeatureEndpoints,
    productBilling,
    productFeatures: productBilling.features,
  };
});

vi.mock("../../src/composition/product-runtime", async () => {
  const { Hono } = await import("hono");
  const { createMeteredRouteHandler } = await import("../../src/composition/metered-route");
  const { productCatalog } = await import("../../src/composition/product-definition");
  return {
    createProductRuntime: (services: any) => {
      const router = new Hono()
        .get("/", (c) => c.json({ success: true, data: { message: "Mock notes" } }))
        .post("/preview", createMeteredRouteHandler(services.meteredOperationService, "notes.preview", async () => ({ preview: "", characters: 0 })))
        .post("/export", createMeteredRouteHandler(services.meteredOperationService, "notes.export", async () => ({ filename: "note.txt", text: "" })));
      return [{
        id: "notes",
        capabilities: productCatalog.capabilities,
        resolveCapabilities: services.capabilityService.resolveForUser,
        routes: [{ id: "notes", mountPath: "/api/v1/notes", access: "user", router, entitlements: productCatalog.entitlements }],
      }];
    },
  };
});
