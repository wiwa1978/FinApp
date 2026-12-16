import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { PlatformDb } from "@platform/platform-db";
import { appPreferences } from "@product/db";
import { COLOR_THEME_IDS } from "@product/contracts";

export const localeSchema = z.enum(["nl", "en"]);
export const themeSchema = z.enum(["system", "light", "dark"]);
export const colorThemeSchema = z.enum(COLOR_THEME_IDS);
export const priceMoveThresholdSchema = z.union([
  z.literal(3),
  z.literal(5),
  z.literal(10),
]);

export const notificationSettingsSchema = z.object({
  priceMoveThresholdPct: priceMoveThresholdSchema,
  enablePriceAlerts: z.boolean(),
  enableEarningsAlerts: z.boolean(),
  enableOtherWealthReminders: z.boolean(),
});

export const appPreferencesSchema = z.object({
  language: localeSchema,
  theme: themeSchema,
  colorTheme: colorThemeSchema,
  privacyMask: z.boolean(),
  sidebarCollapsed: z.boolean(),
  activeAccountId: z.string().nullable(),
  notifications: notificationSettingsSchema,
});

export const appPreferencesPatchSchema = z.object({
  language: localeSchema.optional(),
  theme: themeSchema.optional(),
  colorTheme: colorThemeSchema.optional(),
  privacyMask: z.boolean().optional(),
  sidebarCollapsed: z.boolean().optional(),
  activeAccountId: z.string().nullable().optional(),
  notifications: notificationSettingsSchema.partial().optional(),
});

export type LocalePreference = z.infer<typeof localeSchema>;
export type ThemePreference = z.infer<typeof themeSchema>;
export type ColorThemePreference = z.infer<typeof colorThemeSchema>;
export type NotificationSettings = z.infer<typeof notificationSettingsSchema>;
export type AppPreferences = z.infer<typeof appPreferencesSchema>;
export type AppPreferencesPatch = z.infer<typeof appPreferencesPatchSchema>;

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  language: "nl",
  theme: "system",
  colorTheme: "talvo",
  privacyMask: false,
  sidebarCollapsed: false,
  activeAccountId: null,
  notifications: {
    priceMoveThresholdPct: 5,
    enablePriceAlerts: true,
    enableEarningsAlerts: true,
    enableOtherWealthReminders: true,
  },
};

const PREFERENCES_KEY = "ui_preferences";

function nowIso(): string {
  return new Date().toISOString();
}

export async function getAppPreferences(db: PlatformDb, userId: string): Promise<AppPreferences> {
  const [row] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, PREFERENCES_KEY)))
    .limit(1);

  if (!row) {
    return {
      ...DEFAULT_APP_PREFERENCES,
      notifications: { ...DEFAULT_APP_PREFERENCES.notifications },
    };
  }

  try {
    const parsed = JSON.parse(row.valueJson) as Partial<AppPreferences>;
    const merged: AppPreferences = {
      language: parsed.language ?? DEFAULT_APP_PREFERENCES.language,
      theme: parsed.theme ?? DEFAULT_APP_PREFERENCES.theme,
      colorTheme: parsed.colorTheme ?? DEFAULT_APP_PREFERENCES.colorTheme,
      privacyMask: parsed.privacyMask ?? DEFAULT_APP_PREFERENCES.privacyMask,
      sidebarCollapsed:
        parsed.sidebarCollapsed ?? DEFAULT_APP_PREFERENCES.sidebarCollapsed,
      activeAccountId:
        parsed.activeAccountId !== undefined
          ? parsed.activeAccountId
          : DEFAULT_APP_PREFERENCES.activeAccountId,
      notifications: {
        ...DEFAULT_APP_PREFERENCES.notifications,
        ...(parsed.notifications ?? {}),
      },
    };
    const validated = appPreferencesSchema.safeParse(merged);
    if (validated.success) {
      return validated.data;
    }
  } catch {
    // Fall back to defaults if stored JSON is corrupt
  }

  return {
    ...DEFAULT_APP_PREFERENCES,
    notifications: { ...DEFAULT_APP_PREFERENCES.notifications },
  };
}

export async function updateAppPreferences(
  db: PlatformDb,
  userId: string,
  patch: AppPreferencesPatch
): Promise<AppPreferences> {
  const parsedPatch = appPreferencesPatchSchema.parse(patch);
  const current = await getAppPreferences(db, userId);

  const next: AppPreferences = {
    language: parsedPatch.language ?? current.language,
    theme: parsedPatch.theme ?? current.theme,
    colorTheme: parsedPatch.colorTheme ?? current.colorTheme,
    privacyMask:
      parsedPatch.privacyMask !== undefined
        ? parsedPatch.privacyMask
        : current.privacyMask,
    sidebarCollapsed:
      parsedPatch.sidebarCollapsed !== undefined
        ? parsedPatch.sidebarCollapsed
        : current.sidebarCollapsed,
    activeAccountId:
      parsedPatch.activeAccountId !== undefined
        ? parsedPatch.activeAccountId
        : current.activeAccountId,
    notifications: {
      ...current.notifications,
      ...(parsedPatch.notifications ?? {}),
    },
  };

  const validated = appPreferencesSchema.parse(next);
  const now = nowIso();
  const valueJson = JSON.stringify(validated);

  const [existing] = await db
    .select()
    .from(appPreferences)
    .where(and(eq(appPreferences.userId, userId), eq(appPreferences.key, PREFERENCES_KEY)))
    .limit(1);

  if (existing) {
    await db
      .update(appPreferences)
      .set({ valueJson, updatedAt: now })
      .where(eq(appPreferences.id, existing.id));
  } else {
    await db.insert(appPreferences).values({
      id: crypto.randomUUID(),
      userId,
      key: PREFERENCES_KEY,
      valueJson,
      updatedAt: now,
    });
  }

  return validated;
}
