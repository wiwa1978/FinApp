"use client"

import * as React from "react"
import { Calculator, Coins, Flame, Home, Landmark, PieChart, TrendingUp } from "lucide-react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { ApplicationConfig } from "@platform/contracts"
import {
  getBackendNavItems,
  getLockedBackendNavItems,
  getUserDropdownNavItems,
  type LockedNavDashboardItem,
} from "@/config/backend-navbar-dashboard"
import { MARKETPLACE_PLUGINS, type CalculatorPluginId } from "@/config/marketplace-plugins"
import { getMyApplicationConfig } from "@/lib/api/me"
import { webQueryKeys } from "@/lib/query/keys"
import { createApplicationConfigSnapshot, matchesApplicationConfigSnapshot } from "./application-config-seed"

export interface DashboardNavItem {
  title: string
  url: string
  icon: React.ComponentType<{ className?: string }>
  groupKey?: string
  activePaths?: readonly string[]
}

interface DashboardNavContextValue {
  navItems: DashboardNavItem[]
  allNavItems: DashboardNavItem[]
  lockedNavItems: LockedNavDashboardItem[]
  hiddenNavUrls: string[]
  toggleNavUrl: (url: string) => void
  toggleNavGroup: (groupKey: string) => void
  resetHiddenNav: () => void
  installedPluginIds: CalculatorPluginId[]
  installPlugin: (id: CalculatorPluginId) => void
  uninstallPlugin: (id: CalculatorPluginId) => void
  hasCapability: (capability?: string) => boolean
  userDropdownNavItems: DashboardNavItem[]
}

const HIDDEN_NAV_STORAGE_KEY = "finapp_hidden_nav_urls"
const INSTALLED_PLUGINS_STORAGE_KEY = "finapp_installed_plugins"

const EMPTY_STRINGS: string[] = []
const EMPTY_PLUGINS: CalculatorPluginId[] = []
const navStoreListeners = new Set<() => void>()
let cachedHiddenRaw: string | null | undefined
let cachedHiddenList: string[] = EMPTY_STRINGS
let cachedPluginsRaw: string | null | undefined
let cachedPluginsList: CalculatorPluginId[] = EMPTY_PLUGINS

function subscribeNavStore(listener: () => void) {
  navStoreListeners.add(listener)
  return () => {
    navStoreListeners.delete(listener)
  }
}

function emitNavStoreChange() {
  for (const listener of navStoreListeners) listener()
}

function getHiddenNavSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_STRINGS
  try {
    const raw = window.localStorage.getItem(HIDDEN_NAV_STORAGE_KEY)
    if (raw === cachedHiddenRaw) return cachedHiddenList
    cachedHiddenRaw = raw
    if (!raw) {
      cachedHiddenList = EMPTY_STRINGS
      return cachedHiddenList
    }
    const parsed = JSON.parse(raw) as unknown
    cachedHiddenList = Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : EMPTY_STRINGS
    return cachedHiddenList
  } catch {
    return EMPTY_STRINGS
  }
}

function getInstalledPluginsSnapshot(): CalculatorPluginId[] {
  if (typeof window === "undefined") return EMPTY_PLUGINS
  try {
    const raw = window.localStorage.getItem(INSTALLED_PLUGINS_STORAGE_KEY)
    if (raw === cachedPluginsRaw) return cachedPluginsList
    cachedPluginsRaw = raw
    if (!raw) {
      cachedPluginsList = EMPTY_PLUGINS
      return cachedPluginsList
    }
    const parsed = JSON.parse(raw) as unknown
    const validIds = new Set(MARKETPLACE_PLUGINS.map((p) => p.id))
    cachedPluginsList = Array.isArray(parsed)
      ? parsed.filter(
          (v): v is CalculatorPluginId =>
            typeof v === "string" && validIds.has(v as CalculatorPluginId),
        )
      : EMPTY_PLUGINS
    return cachedPluginsList
  } catch {
    return EMPTY_PLUGINS
  }
}

const PLUGIN_ICON_MAP = {
  Calculator,
  Landmark,
  Coins,
  TrendingUp,
  Flame,
  PieChart,
  Home,
} as const

const PLUGIN_TITLE_KEY: Record<CalculatorPluginId, string> = {
  "calc-cgt": "finapp.nav.calcCgt",
  "calc-tob": "finapp.nav.calcTob",
  "calc-dividend": "finapp.nav.calcDividend",
  "calc-compound": "finapp.nav.calcCompound",
  "calc-fire": "finapp.nav.calcFire",
  "calc-allocation": "finapp.nav.calcAllocation",
  "calc-mortgage": "finapp.nav.calcMortgage",
}

const DashboardNavContext = React.createContext<DashboardNavContextValue | undefined>(undefined)

export function DashboardNavProvider({ children, initialApplicationConfig }: { children: React.ReactNode; initialApplicationConfig?: ApplicationConfig }) {
  const queryClient = useQueryClient()
  const [initialSnapshot] = React.useState(() => {
    const state = queryClient.getQueryState<ApplicationConfig>(webQueryKeys.applicationConfig)
    return createApplicationConfigSnapshot(state?.data, state?.dataUpdatedAt)
  })
  const applicationConfigQuery = useQuery({
    queryKey: webQueryKeys.applicationConfig,
    queryFn: getMyApplicationConfig,
    initialData: initialApplicationConfig,
    staleTime: 60_000,
  })
  const currentState = queryClient.getQueryState<ApplicationConfig>(webQueryKeys.applicationConfig)
  const useServerConfig = initialApplicationConfig !== undefined && matchesApplicationConfigSnapshot(
    initialSnapshot,
    currentState?.data,
    currentState?.dataUpdatedAt,
  )
  const applicationConfig = useServerConfig ? initialApplicationConfig : applicationConfigQuery.data

  React.useEffect(() => {
    if (!initialApplicationConfig) return
    const state = queryClient.getQueryState<ApplicationConfig>(webQueryKeys.applicationConfig)
    if (matchesApplicationConfigSnapshot(initialSnapshot, state?.data, state?.dataUpdatedAt)) {
      queryClient.setQueryData(webQueryKeys.applicationConfig, initialApplicationConfig)
    }
  }, [initialApplicationConfig, initialSnapshot, queryClient])

  const allNavItems = React.useMemo(
    () => getBackendNavItems(applicationConfig),
    [applicationConfig],
  )
  const lockedNavItems = React.useMemo(
    () => getLockedBackendNavItems(applicationConfig),
    [applicationConfig],
  )

  const hiddenNavUrls = React.useSyncExternalStore(
    subscribeNavStore,
    getHiddenNavSnapshot,
    () => EMPTY_STRINGS,
  )
  const installedPluginIds = React.useSyncExternalStore(
    subscribeNavStore,
    getInstalledPluginsSnapshot,
    () => EMPTY_PLUGINS,
  )

  const saveInstalledPlugins = React.useCallback((next: CalculatorPluginId[]) => {
    if (typeof window !== "undefined") {
      try {
        const serialized = JSON.stringify(next)
        window.localStorage.setItem(INSTALLED_PLUGINS_STORAGE_KEY, serialized)
        cachedPluginsRaw = serialized
        cachedPluginsList = next
        emitNavStoreChange()
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [])

  const installPlugin = React.useCallback(
    (id: CalculatorPluginId) => {
      if (installedPluginIds.includes(id)) return
      saveInstalledPlugins([...installedPluginIds, id])
    },
    [installedPluginIds, saveInstalledPlugins],
  )

  const uninstallPlugin = React.useCallback(
    (id: CalculatorPluginId) => {
      saveInstalledPlugins(installedPluginIds.filter((existing) => existing !== id))
    },
    [installedPluginIds, saveInstalledPlugins],
  )

  const saveHiddenNav = React.useCallback((next: string[]) => {
    if (typeof window !== "undefined") {
      try {
        const serialized = JSON.stringify(next)
        window.localStorage.setItem(HIDDEN_NAV_STORAGE_KEY, serialized)
        cachedHiddenRaw = serialized
        cachedHiddenList = next
        emitNavStoreChange()
      } catch {
        // Ignore storage quota errors
      }
    }
  }, [])

  const toggleNavUrl = React.useCallback(
    (url: string) => {
      const exists = hiddenNavUrls.includes(url)
      const next = exists
        ? hiddenNavUrls.filter((u) => u !== url)
        : [...hiddenNavUrls, url]
      saveHiddenNav(next)
    },
    [hiddenNavUrls, saveHiddenNav],
  )

  const toggleNavGroup = React.useCallback(
    (groupKey: string) => {
      const groupUrls = allNavItems
        .filter((item) => (item.groupKey ?? "__ungrouped__") === groupKey)
        .map((item) => item.url)
      if (groupUrls.length === 0) return
      const allHidden = groupUrls.every((u) => hiddenNavUrls.includes(u))
      const next = allHidden
        ? hiddenNavUrls.filter((u) => !groupUrls.includes(u))
        : Array.from(new Set([...hiddenNavUrls, ...groupUrls]))
      saveHiddenNav(next)
    },
    [allNavItems, hiddenNavUrls, saveHiddenNav],
  )

  const resetHiddenNav = React.useCallback(() => {
    saveHiddenNav([])
  }, [saveHiddenNav])

  const capabilities = applicationConfig?.capabilities
  const hasCapability = React.useCallback(
    (capability?: string) => {
      if (!capability) return true
      if (!capabilities) return true
      return capabilities.includes(capability)
    },
    [capabilities],
  )

  const installedPluginNavItems = React.useMemo<DashboardNavItem[]>(
    () =>
      MARKETPLACE_PLUGINS.filter(
        (p) => installedPluginIds.includes(p.id) && hasCapability(p.requiredCapability),
      ).map((p) => ({
        title: PLUGIN_TITLE_KEY[p.id],
        url: p.url,
        icon: PLUGIN_ICON_MAP[p.iconKey],
        groupKey: "finapp.nav.groupCalculators",
      })),
    [installedPluginIds, hasCapability],
  )

  const navItems = React.useMemo(
    () => [
      ...allNavItems.filter((item) => !hiddenNavUrls.includes(item.url)),
      ...installedPluginNavItems,
    ],
    [allNavItems, hiddenNavUrls, installedPluginNavItems],
  )

  return (
    <DashboardNavContext.Provider value={{
      navItems,
      allNavItems,
      lockedNavItems,
      hiddenNavUrls,
      toggleNavUrl,
      toggleNavGroup,
      resetHiddenNav,
      installedPluginIds,
      installPlugin,
      uninstallPlugin,
      hasCapability,
      userDropdownNavItems: getUserDropdownNavItems(applicationConfig),
    }}>
      {children}
    </DashboardNavContext.Provider>
  )
}

export function useDashboardNav() {
  const context = React.useContext(DashboardNavContext)
  if (context === undefined) {
    throw new Error("useDashboardNav must be used within a DashboardNavProvider")
  }
  return context
}
