"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocale } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import type {
  AccountRecord,
  TaxProfileRecord,
  TaxpayerRecord,
} from "@/features/finapp/lib/serviceTypes";
import {
  DEFAULT_APP_PREFERENCES,
  type AppPreferences,
  type AppPreferencesPatch,
  type ColorThemePreference,
  type ThemePreference,
} from "@/features/finapp/lib/serviceTypes";
import { getMessages, type FinappLocale as Locale, type Messages } from "@product/contracts";

interface BootstrapResponse {
  taxpayers: TaxpayerRecord[];
  accounts: AccountRecord[];
  taxProfiles: TaxProfileRecord[];
  preferences?: AppPreferences;
}

interface AppContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  setTheme: (theme: ThemePreference) => void;
  colorTheme: ColorThemePreference;
  setColorTheme: (colorTheme: ColorThemePreference) => void;
  hideAmounts: boolean;
  setHideAmounts: (hide: boolean) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  activeAccountId: string | null;
  setActiveAccountId: (accountId: string | null) => void;
  preferences: AppPreferences;
  updatePreferences: (patch: AppPreferencesPatch) => Promise<void>;
  messages: Messages;
  loading: boolean;
  error: string | null;
  taxpayers: TaxpayerRecord[];
  accounts: AccountRecord[];
  taxProfiles: TaxProfileRecord[];
  activeTaxpayerId: string | null;
  activeTaxpayer: TaxpayerRecord | null;
  activeTaxProfile: TaxProfileRecord | null;
  setActiveTaxpayerId: (id: string) => void;
  selectedTaxYear: number;
  setSelectedTaxYear: (year: number) => void;
  refresh: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const ACTIVE_TAXPAYER_STORAGE_KEY = "mwb_active_taxpayer_id";

let cachedBootstrap: BootstrapResponse | null = null;

function getDefaultTaxYear(): number {
  return Math.max(2026, new Date().getFullYear());
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const existing = useContext(AppContext);
  if (existing) {
    return <>{children}</>;
  }
  return <AppProviderInner>{children}</AppProviderInner>;
}

function AppProviderInner({ children }: { children: React.ReactNode }) {
  const nextIntlLocale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const activeLocale: Locale = nextIntlLocale === "en" ? "en" : "nl";

  const [preferences, setPreferences] = useState<AppPreferences>(
    () => cachedBootstrap?.preferences ?? DEFAULT_APP_PREFERENCES
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState(true);
  const [loading, setLoading] = useState(() => cachedBootstrap === null);
  const [error, setError] = useState<string | null>(null);
  const [taxpayers, setTaxpayers] = useState<TaxpayerRecord[]>(
    () => cachedBootstrap?.taxpayers ?? []
  );
  const [accounts, setAccounts] = useState<AccountRecord[]>(
    () => cachedBootstrap?.accounts ?? []
  );
  const [taxProfiles, setTaxProfiles] = useState<TaxProfileRecord[]>(
    () => cachedBootstrap?.taxProfiles ?? []
  );
  const [activeTaxpayerId, setActiveTaxpayerIdState] = useState<string | null>(() => {
    if (!cachedBootstrap) return null;
    const stored =
      typeof window !== "undefined"
        ? window.localStorage.getItem(ACTIVE_TAXPAYER_STORAGE_KEY)
        : null;
    if (stored && cachedBootstrap.taxpayers.some((t) => t.id === stored)) {
      return stored;
    }
    return (
      cachedBootstrap.taxpayers.find((t) => t.isDefault)?.id ??
      cachedBootstrap.taxpayers[0]?.id ??
      null
    );
  });
  const [selectedTaxYear, setSelectedTaxYear] = useState<number>(
    getDefaultTaxYear
  );

  // Track OS color scheme for "system" theme
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemPrefersDark(media.matches);
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const resolvedTheme: "light" | "dark" =
    preferences.theme === "system"
      ? systemPrefersDark
        ? "dark"
        : "light"
      : preferences.theme;

  // Theme and color palette are managed by the boilerplate ThemeProvider.
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = activeLocale;
  }, [activeLocale]);

  const updatePreferences = useCallback(async (patch: AppPreferencesPatch) => {
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      notifications: patch.notifications
        ? { ...prev.notifications, ...patch.notifications }
        : prev.notifications,
      benchmarks: patch.benchmarks
        ? { ...prev.benchmarks, ...patch.benchmarks }
        : prev.benchmarks,
    }));

    try {
      const res = await finappFetch("/api/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = (await res.json()) as { preferences: AppPreferences };
        setPreferences(data.preferences);
      }
    } catch {
      // Keep optimistic state if offline/transient error
    }
  }, []);

  const setLocale = useCallback(
    (next: Locale) => {
      void updatePreferences({ language: next });
      if (next !== activeLocale) {
        router.replace(pathname, { locale: next });
      }
    },
    [updatePreferences, activeLocale, router, pathname]
  );

  const setTheme = useCallback(
    (next: ThemePreference) => {
      void updatePreferences({ theme: next });
    },
    [updatePreferences]
  );

  const setColorTheme = useCallback(
    (next: ColorThemePreference) => {
      void updatePreferences({ colorTheme: next });
    },
    [updatePreferences]
  );

  const setHideAmounts = useCallback(
    (hide: boolean) => {
      void updatePreferences({ privacyMask: hide });
    },
    [updatePreferences]
  );

  const setSidebarCollapsed = useCallback(
    (collapsed: boolean) => {
      void updatePreferences({ sidebarCollapsed: collapsed });
    },
    [updatePreferences]
  );

  const setActiveAccountId = useCallback(
    (accountId: string | null) => {
      void updatePreferences({ activeAccountId: accountId });
    },
    [updatePreferences]
  );

  const setActiveTaxpayerId = useCallback((id: string) => {
    setActiveTaxpayerIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_TAXPAYER_STORAGE_KEY, id);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const res = await finappFetch("/api/bootstrap", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Bootstrap failed (${res.status})`);
      }
      const data = (await res.json()) as BootstrapResponse;
      cachedBootstrap = data;
      setTaxpayers(data.taxpayers);
      setAccounts(data.accounts);
      setTaxProfiles(data.taxProfiles);
      if (data.preferences) {
        setPreferences(data.preferences);
      }

      setActiveTaxpayerIdState((current) => {
        const stored =
          typeof window !== "undefined"
            ? window.localStorage.getItem(ACTIVE_TAXPAYER_STORAGE_KEY)
            : null;
        const candidate = current ?? stored;
        if (candidate && data.taxpayers.some((t) => t.id === candidate)) {
          return candidate;
        }
        const fallback =
          data.taxpayers.find((t) => t.isDefault) ?? data.taxpayers[0] ?? null;
        return fallback ? fallback.id : null;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const activeTaxpayer = useMemo(
    () => taxpayers.find((t) => t.id === activeTaxpayerId) ?? null,
    [taxpayers, activeTaxpayerId]
  );

  const activeTaxProfile = useMemo(
    () => taxProfiles.find((p) => p.taxpayerId === activeTaxpayerId) ?? null,
    [taxProfiles, activeTaxpayerId]
  );

  const messages = useMemo(
    () => getMessages(activeLocale),
    [activeLocale]
  );

  const value: AppContextValue = {
    locale: activeLocale,
    setLocale,
    theme: preferences.theme,
    resolvedTheme,
    setTheme,
    colorTheme: preferences.colorTheme ?? "talvo",
    setColorTheme,
    hideAmounts: preferences.privacyMask,
    setHideAmounts,
    sidebarCollapsed: preferences.sidebarCollapsed,
    setSidebarCollapsed,
    activeAccountId: preferences.activeAccountId,
    setActiveAccountId,
    preferences,
    updatePreferences,
    messages,
    loading,
    error,
    taxpayers,
    accounts,
    taxProfiles,
    activeTaxpayerId,
    activeTaxpayer,
    activeTaxProfile,
    setActiveTaxpayerId,
    selectedTaxYear,
    setSelectedTaxYear,
    refresh,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useAppOptional(): AppContextValue | null {
  return useContext(AppContext);
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside AppProvider");
  }
  return ctx;
}
