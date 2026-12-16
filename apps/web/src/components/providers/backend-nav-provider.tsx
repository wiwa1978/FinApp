"use client"

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import type { ApplicationConfig } from "@platform/contracts"
import { getBackendNavItems, getUserDropdownNavItems } from "@/config/backend-navbar-dashboard"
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
  hiddenNavUrls: string[]
  toggleNavUrl: (url: string) => void
  toggleNavGroup: (groupKey: string) => void
  resetHiddenNav: () => void
  userDropdownNavItems: DashboardNavItem[]
}

const HIDDEN_NAV_STORAGE_KEY = "finapp_hidden_nav_urls"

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

  const [hiddenNavUrls, setHiddenNavUrls] = React.useState<string[]>([])

  React.useEffect(() => {
    if (typeof window === "undefined") return
    try {
      const raw = window.localStorage.getItem(HIDDEN_NAV_STORAGE_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        setHiddenNavUrls(parsed.filter((v): v is string => typeof v === "string"))
      }
    } catch {
      // Ignore malformed storage
    }
  }, [])

  const saveHiddenNav = React.useCallback((next: string[]) => {
    setHiddenNavUrls(next)
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(HIDDEN_NAV_STORAGE_KEY, JSON.stringify(next))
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

  const navItems = React.useMemo(
    () => allNavItems.filter((item) => !hiddenNavUrls.includes(item.url)),
    [allNavItems, hiddenNavUrls],
  )

  return (
    <DashboardNavContext.Provider value={{
      navItems,
      allNavItems,
      hiddenNavUrls,
      toggleNavUrl,
      toggleNavGroup,
      resetHiddenNav,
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
