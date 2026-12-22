import { Hono } from "hono";
import type { PlatformApiModule } from "@platform/module-contracts";
import type { PlatformServices } from "../bootstrap";
import type { AppEnv } from "../context";
import { productCatalog } from "./product-definition";
import { createAnalyticsRouter } from "../product/routes/analytics";
import { createBankingRouter } from "../product/routes/banking";
import { createInstrumentsRouter } from "../product/routes/instruments";
import { createMarketsRouter } from "../product/routes/markets";
import { createPortfolioRouter } from "../product/routes/portfolio";
import { createScreenerRouter } from "../product/routes/screener";
import { createTaxesRouter } from "../product/routes/taxes";
import { createTransactionsRouter } from "../product/routes/transactions";
import { createAdminTierRouter } from "../product/routes/adminTiers";
import { createAdminInsightsRouter } from "../product/routes/adminInsights";
import { resolveTierCapabilitiesForUser } from "../product/services/tierMatrix";
import { exportDatabaseBackup, resetDatabase } from "../product/services/backup";

export function createProductRuntime(services: PlatformServices): readonly PlatformApiModule[] {
  const router = new Hono<AppEnv>();

  router.route("/", createPortfolioRouter(services.db));
  router.route("/", createInstrumentsRouter(services.db));
  router.route("/", createMarketsRouter());
  router.route("/", createScreenerRouter(services.db));
  router.route("/", createTransactionsRouter(services.db));
  router.route("/", createTaxesRouter(services.db));
  router.route("/", createAnalyticsRouter(services.db));
  router.route("/", createBankingRouter(services.db));

  const adminRouter = new Hono<AppEnv>();
  adminRouter.route("/", createAdminTierRouter(services.db));
  adminRouter.route("/", createAdminInsightsRouter(services.db));

  return [
    {
      id: "finapp",
      capabilities: productCatalog.capabilities,
      resolveCapabilities: (userId: string) =>
        resolveTierCapabilitiesForUser(
          services.db,
          userId,
          services.capabilityService.resolveForUser
        ),
      privacy: {
        async exportUserData(userId: string) {
          return exportDatabaseBackup(services.db, userId);
        },
        async deleteUserData(userId: string) {
          await resetDatabase(services.db, userId);
        },
      },
      routes: [
        {
          id: "finapp",
          mountPath: "/api/v1/finapp",
          access: "user",
          router,
          entitlements: productCatalog.entitlements,
        },
        {
          id: "finapp-admin",
          mountPath: "/admin/finapp",
          access: "admin",
          router: adminRouter,
        },
      ],
    },
  ];
}
