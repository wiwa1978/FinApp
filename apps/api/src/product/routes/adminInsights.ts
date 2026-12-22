import { Hono } from "hono";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import { getAdminProductInsights } from "../services/adminInsights";

export function createAdminInsightsRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/insights", async (c) => {
    const insights = await getAdminProductInsights(db);
    return c.json(insights);
  });

  return app;
}
