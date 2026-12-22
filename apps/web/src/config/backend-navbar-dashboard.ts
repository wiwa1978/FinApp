import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bike,
  BookOpen,
  Boxes,
  Cable,
  CalendarDays,
  ChartNoAxesCombined,
  Coins,
  CreditCard,
  FileText,
  GitCompareArrows,
  Globe,
  HeartPulse,
  Home,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  LucideIcon,
  Map,
  Package,
  PieChart,
  Route,
  Settings,
  ShoppingCart,
  SlidersHorizontal,
  Star,
  TrendingUp,
  Trophy,
  Upload,
  Wallet,
} from "lucide-react";
import { resolveProductAccountNavigation, resolveProductNavigation } from "@platform/module-contracts";

import { productWebContributions } from "@/composition/product";

export interface BackendNavDashboardItem {
  order?: number;
  title: string;
  url: string;
  icon: LucideIcon;
  groupKey?: string;
  requiresBillingSurface?: true;
  activePaths?: readonly string[];
}

type BillingSurfaceConfig = {
  billing?: {
    creditSurfacesEnabled?: boolean;
    subscriptionSurfacesEnabled?: boolean;
    transactionSurfacesEnabled?: boolean;
  };
  capabilities?: string[];
} | null | undefined;

const productNavigationIcons: Record<string, LucideIcon> = {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Bike,
  BookOpen,
  Cable,
  CalendarDays,
  ChartNoAxesCombined,
  Coins,
  CreditCard,
  GitCompareArrows,
  Globe,
  HeartPulse,
  Home,
  Landmark,
  LayoutGrid,
  Map,
  PieChart,
  SlidersHorizontal,
  Star,
  TrendingUp,
  Route,
  Trophy,
  Upload,
  boxes: Boxes,
  file: FileText,
  package: Package,
  cart: ShoppingCart,
};


export const BackendNavItems: BackendNavDashboardItem[] = [
  {
    title: "dashboard.nav.overview",
    url: "/dashboard",
    icon: LayoutDashboard,
  },
];

export const UserDropdownNavItems: BackendNavDashboardItem[] = [
  {
    title: "dashboard.nav.settings",
    url: "/settings",
    icon: Settings,
  },
  {
    title: "dashboard.nav.finappSettings",
    url: "/extensions/settings",
    icon: SlidersHorizontal,
  },
  {
    title: "dashboard.nav.billing",
    url: "/billing",
    icon: Wallet,
  },
];

export function hasBillingSurface(config: BillingSurfaceConfig) {
  const billingEnabled = config?.billing?.creditSurfacesEnabled === true
    || config?.billing?.subscriptionSurfacesEnabled === true
    || config?.billing?.transactionSurfacesEnabled === true;

  return billingEnabled;
}

function filterBillingSurfaceItems<T extends { requiresBillingSurface?: true }>(items: T[], config: BillingSurfaceConfig): T[] {
  const billingEnabled = hasBillingSurface(config);

  return items.filter((item) => !item.requiresBillingSurface || billingEnabled);
}

export function getBackendNavItems(config: BillingSurfaceConfig): BackendNavDashboardItem[] {
  const hidden = new Set(productWebContributions.flatMap(item => item.hiddenSidebarPaths ?? []));
  const platformItems = filterBillingSurfaceItems(BackendNavItems, config).filter(item => !hidden.has(item.url));
  const productItems = resolveProductNavigation(productWebContributions, config?.capabilities).map((item) => ({
    order: item.order,
    title: item.labelKey,
    url: item.href,
    icon: productNavigationIcons[item.iconKey ?? ""] ?? Package,
    ...(item.groupKey ? { groupKey: item.groupKey } : {}),
    ...(item.activePaths ? { activePaths: item.activePaths } : {}),
  }));
  return [...platformItems, ...productItems].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export interface LockedNavDashboardItem extends BackendNavDashboardItem {
  requiredCapability: string;
  requiredTier: "Pro";
}

export function getLockedBackendNavItems(config: BillingSurfaceConfig): LockedNavDashboardItem[] {
  const owned = new Set(config?.capabilities ?? []);
  return productWebContributions
    .flatMap((c) => c.navigation ?? [])
    .filter((item) => item.requiredCapability && !owned.has(item.requiredCapability))
    .map((item) => ({
      order: item.order,
      title: item.labelKey,
      url: item.href,
      icon: productNavigationIcons[item.iconKey ?? ""] ?? Package,
      ...(item.groupKey ? { groupKey: item.groupKey } : {}),
      requiredCapability: item.requiredCapability!,
      requiredTier: "Pro" as const,
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

export function getUserDropdownNavItems(config: BillingSurfaceConfig): BackendNavDashboardItem[] {
  const platformItems = filterBillingSurfaceItems(UserDropdownNavItems, config);
  const productItems = resolveProductAccountNavigation(productWebContributions, config?.capabilities).map((item) => ({
    title: item.labelKey,
    url: item.href,
    icon: productNavigationIcons[item.iconKey ?? ""] ?? Package,
  }));
  return [...platformItems, ...productItems];
}
