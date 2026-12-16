import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  applicationSettings,
  user,
  userSubscriptions,
  type PlatformDb,
} from "@platform/platform-db";
import { subscriptionAccessCondition } from "../../modules/billing/subscription-service";
import billingConfig from "../../composition/product-billing.json";

export const TIER_MATRIX_SETTING_KEY = "finapp.tier_matrix";

export const REGISTERED_CAPABILITY_KEYS = Object.keys(
  billingConfig.features
) as string[];

const validCapabilitySet = new Set(REGISTERED_CAPABILITY_KEYS);

export const tierMatrixSchema = z.object({
  billingEnforced: z.boolean(),
  tiers: z.object({
    free: z.array(z.string().refine((k) => validCapabilitySet.has(k))),
    bronze: z.array(z.string().refine((k) => validCapabilitySet.has(k))),
    silver: z.array(z.string().refine((k) => validCapabilitySet.has(k))),
    gold: z.array(z.string().refine((k) => validCapabilitySet.has(k))),
  }),
});

export type TierMatrixConfig = z.infer<typeof tierMatrixSchema>;

export const DEFAULT_TIER_MATRIX: TierMatrixConfig = {
  billingEnforced: false,
  tiers: {
    free: ["finapp.access"],
    bronze: [
      "finapp.access",
      "finapp.portfolio.core",
      "finapp.markets.basic",
      "finapp.calculators.basic",
    ],
    silver: [
      "finapp.access",
      "finapp.portfolio.core",
      "finapp.markets.basic",
      "finapp.calculators.basic",
      "finapp.portfolio.analytics",
      "finapp.taxes",
      "finapp.banking",
      "finapp.calculators.dividend",
    ],
    gold: [...REGISTERED_CAPABILITY_KEYS],
  },
};

export function listCapabilityCatalog(): Array<{ key: string; name: string }> {
  return Object.entries(billingConfig.features).map(([key, def]) => ({
    key,
    name: def.name,
  }));
}

export async function getTierMatrix(db: PlatformDb): Promise<TierMatrixConfig> {
  const [row] = await db
    .select({ value: applicationSettings.value })
    .from(applicationSettings)
    .where(eq(applicationSettings.key, TIER_MATRIX_SETTING_KEY))
    .limit(1);

  if (!row) {
    return DEFAULT_TIER_MATRIX;
  }

  const parsed = tierMatrixSchema.safeParse(row.value);
  return parsed.success ? parsed.data : DEFAULT_TIER_MATRIX;
}

export async function saveTierMatrix(
  db: PlatformDb,
  matrix: TierMatrixConfig,
  updatedByUserId: string
): Promise<TierMatrixConfig> {
  const deduped: TierMatrixConfig = {
    billingEnforced: matrix.billingEnforced,
    tiers: {
      free: Array.from(new Set(matrix.tiers.free)),
      bronze: Array.from(new Set(matrix.tiers.bronze)),
      silver: Array.from(new Set(matrix.tiers.silver)),
      gold: Array.from(new Set(matrix.tiers.gold)),
    },
  };

  await db
    .insert(applicationSettings)
    .values({
      key: TIER_MATRIX_SETTING_KEY,
      value: deduped,
      valueType: "number",
      description: "MeerwaardeBelasting SaaS tier-to-capability matrix",
      updatedByUserId,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: applicationSettings.key,
      set: {
        value: deduped,
        valueType: "number",
        updatedByUserId,
        updatedAt: new Date(),
      },
    });

  return deduped;
}

export async function resolveTierCapabilitiesForUser(
  db: PlatformDb,
  userId: string,
  fallbackResolve: (userId: string) => Promise<readonly string[]>
): Promise<readonly string[]> {
  const matrix = await getTierMatrix(db);
  if (!matrix.billingEnforced) {
    return fallbackResolve(userId);
  }

  const account = await db.query.user.findFirst({
    where: eq(user.id, userId),
    columns: { fullProductAccess: true },
  });
  if (account?.fullProductAccess) {
    return REGISTERED_CAPABILITY_KEYS;
  }

  const subs = await db
    .select({ planKey: userSubscriptions.planKey })
    .from(userSubscriptions)
    .where(eq(userSubscriptions.userId, userId));

  // Also check active subscription condition if any plan matches bronze/silver/gold
  const activeSubs = await db
    .select({ planKey: userSubscriptions.planKey })
    .from(userSubscriptions)
    .where(subscriptionAccessCondition());
  const activeSet = new Set(activeSubs.map((s) => s.planKey.toLowerCase()));
  const userPlans = subs
    .map((s) => s.planKey.toLowerCase())
    .filter((k) => activeSet.has(k));

  if (userPlans.some((k) => k.includes("gold"))) {
    return matrix.tiers.gold;
  }
  if (userPlans.some((k) => k.includes("silver"))) {
    return matrix.tiers.silver;
  }
  if (userPlans.some((k) => k.includes("bronze"))) {
    return matrix.tiers.bronze;
  }
  return matrix.tiers.free;
}
