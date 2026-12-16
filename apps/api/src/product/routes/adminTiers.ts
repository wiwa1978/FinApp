import { Hono } from "hono";
import { ZodError } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import type { AppEnv } from "../../context";
import {
  DEFAULT_TIER_MATRIX,
  getTierMatrix,
  listCapabilityCatalog,
  saveTierMatrix,
  tierMatrixSchema,
} from "../services/tierMatrix";

export function createAdminTierRouter(db: PlatformDb) {
  const app = new Hono<AppEnv>();

  app.get("/tier-matrix", async (c) => {
    const matrix = await getTierMatrix(db);
    return c.json({
      matrix,
      defaults: DEFAULT_TIER_MATRIX,
      capabilities: listCapabilityCatalog(),
    });
  });

  app.put("/tier-matrix", async (c) => {
    try {
      const body: unknown = await c.req.json();
      const parsed = tierMatrixSchema.parse(body);
      const adminUserId = c.get("authUser")!.id;
      const saved = await saveTierMatrix(db, parsed, adminUserId);
      return c.json({ matrix: saved });
    } catch (error) {
      if (error instanceof ZodError) {
        return c.json(
          { error: "Invalid tier matrix payload", details: error.flatten() },
          400
        );
      }
      const message =
        error instanceof Error ? error.message : "Failed to save tier matrix";
      return c.json({ error: message }, 500);
    }
  });

  return app;
}
