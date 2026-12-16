import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TIER_MATRIX,
  listCapabilityCatalog,
  tierMatrixSchema,
} from "../../src/product/services/tierMatrix";
import { createAdminTierRouter } from "../../src/product/routes/adminTiers";

describe("admin tier matrix", () => {
  it("validates tier matrix payloads and rejects unknown capabilities", () => {
    expect(tierMatrixSchema.safeParse(DEFAULT_TIER_MATRIX).success).toBe(true);
    expect(
      tierMatrixSchema.safeParse({
        billingEnforced: true,
        tiers: {
          ...DEFAULT_TIER_MATRIX.tiers,
          bronze: ["finapp.unknown.cap"],
        },
      }).success
    ).toBe(false);
  });

  it("exposes GET /tier-matrix with all 11 registered capabilities", async () => {
    const fakeDb = {
      select: vi.fn().mockReturnValue({
        from: vi.fn().mockReturnValue({
          where: vi.fn().mockReturnValue({
            limit: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    };

    const app = createAdminTierRouter(fakeDb as never);
    const res = await app.request("/tier-matrix");
    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      matrix: typeof DEFAULT_TIER_MATRIX;
      capabilities: Array<{ key: string; name: string }>;
    };
    expect(body.matrix).toEqual(DEFAULT_TIER_MATRIX);
    expect(body.capabilities).toEqual(listCapabilityCatalog());
    expect(body.capabilities.length).toBe(11);
  });

  it("rejects invalid PUT /tier-matrix payloads with 400", async () => {
    const fakeDb = {};
    const app = createAdminTierRouter(fakeDb as never);
    const res = await app.request("/tier-matrix", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        billingEnforced: true,
        tiers: {
          free: ["not.a.valid.cap"],
          bronze: [],
          silver: [],
          gold: [],
        },
      }),
    });
    expect(res.status).toBe(400);
  });
});
