"use client";

import { finappFetch } from "@/features/finapp/lib/api";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { usePathname } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  Calculator,
  Check,
  ChevronDown,
  Coins,
  CreditCard,
  Eye,
  EyeOff,
  FileDown,
  FileSpreadsheet,
  Globe,
  Home,
  Landmark,
  LayoutGrid,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useApp } from "./AppProvider";
import { GlobalSearchModal } from "./GlobalSearchModal";
import { SaleSimulatorModal } from "./simulator/SaleSimulatorModal";
import { formatEur } from "@product/contracts";
import type { AppNotification } from "@/features/finapp/lib/serviceTypes";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    locale,
    setLocale,
    theme,
    setTheme,
    hideAmounts,
    setHideAmounts,
    sidebarCollapsed,
    setSidebarCollapsed,
    activeAccountId,
    setActiveAccountId,
    messages,
    taxpayers,
    accounts,
    activeTaxpayer,
    activeTaxpayerId,
    setActiveTaxpayerId,
    selectedTaxYear,
  } = useApp();

  const [simulatorOpen, setSimulatorOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [bankAccountsList, setBankAccountsList] = useState<
    Array<{ id: string; name: string; institution: string; balanceEur: number }>
  >([]);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  useEffect(() => {
    finappFetch("/api/notifications", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { notifications: [] }))
      .then((json: { notifications?: AppNotification[] }) => {
        setNotifications(json.notifications ?? []);
      })
      .catch(() => {});
    finappFetch("/api/banking/accounts", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { accounts: [] }))
      .then(
        (json: {
          accounts?: Array<{
            id: string;
            name: string;
            institution: string;
            balanceEur: number;
          }>;
        }) => {
          setBankAccountsList(json.accounts ?? []);
        }
      )
      .catch(() => {});
  }, [pathname]);

  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const notificationsRef = useRef<HTMLDivElement | null>(null);
  const switcherRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (addMenuRef.current && !addMenuRef.current.contains(target)) {
        setAddMenuOpen(false);
      }
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(target)
      ) {
        setNotificationsOpen(false);
      }
      if (switcherRef.current && !switcherRef.current.contains(target)) {
        setSwitcherOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const pdfHref = activeTaxpayerId
    ? `/api/tax-return/pdf?taxpayerId=${encodeURIComponent(activeTaxpayerId)}&year=${selectedTaxYear}`
    : `/api/tax-return/pdf?year=${selectedTaxYear}`;

  const activeTaxpayerAccounts = useMemo(() => {
    if (!activeTaxpayerId) return accounts;
    return accounts.filter((acc) =>
      acc.ownerships.some((o) => o.taxpayerId === activeTaxpayerId)
    );
  }, [accounts, activeTaxpayerId]);

  const activeAccount = useMemo(
    () =>
      activeAccountId
        ? activeTaxpayerAccounts.find((a) => a.id === activeAccountId) ?? null
        : null,
    [activeTaxpayerAccounts, activeAccountId]
  );

  const banksNav = [
    { href: "/bank/home", label: locale === "nl" ? "Home" : "Home", icon: Home, match: ["/bank/home"] },
    { href: "/bank/spending", label: locale === "nl" ? "Uitgaven" : "Spending", icon: PieChart, match: ["/bank/spending"] },
    { href: "/bank/budget", label: locale === "nl" ? "Budget" : "Budget", icon: CreditCard, match: ["/bank/budget"] },
    { href: "/bank/transactions", label: locale === "nl" ? "Transacties" : "Transactions", icon: ArrowLeftRight, match: ["/bank/transactions"] },
    { href: "/bank/insights", label: locale === "nl" ? "Inzichten" : "Insights", icon: TrendingUp, match: ["/bank/insights"] },
  ];

  const portfolioNav = [
    { href: "/", label: messages.shell.navOverview, icon: LayoutGrid, match: ["/"] },
    {
      href: "/beleggingen",
      label: messages.shell.navHoldings,
      icon: BarChart3,
      match: ["/beleggingen", "/portfolio"],
    },
    {
      href: "/analyse",
      label: messages.shell.navAnalysis,
      icon: PieChart,
      match: ["/analyse"],
    },
    {
      href: "/dividend",
      label: messages.shell.navDividend,
      icon: Coins,
      match: ["/dividend"],
    },
    {
      href: "/belastingen",
      label: messages.shell.navTaxes,
      icon: Landmark,
      match: ["/belastingen", "/simuleren"],
    },
  ];

  const discoverNav = [
    { href: "/markten", label: messages.shell.navMarkets, icon: Globe, match: ["/markten"] },
    { href: "/screener", label: messages.shell.navScreener, icon: BarChart3, match: ["/screener"] },
    { href: "/etf-screener", label: messages.shell.navEtfScreener, icon: BarChart3, match: ["/etf-screener"] },
    { href: "/volglijst", label: messages.shell.navWatchlist, icon: Star, match: ["/volglijst"] },
    { href: "/leren", label: messages.shell.navLearn, icon: BookOpen, match: ["/leren"] },
  ];

  const isNavActive = (match: string[]) =>
    match.some((prefix) =>
      prefix === "/" ? pathname === "/" : pathname.startsWith(prefix)
    );

  return (
    <div
      className="flex min-h-screen transition-colors duration-150"
      style={{ backgroundColor: "var(--app-bg)", color: "var(--app-text)" }}
    >

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b px-4 backdrop-blur sm:px-6"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
          }}
        >
          {/* Mobile Brand + Search Trigger */}
          <div className="flex flex-1 items-center gap-3">
            <Link
              href="/dashboard"
              className="text-base font-bold tracking-tight md:hidden"
              style={{ color: "var(--app-text)" }}
            >
              {messages.shell.brand}
            </Link>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="relative hidden w-full max-w-sm items-center rounded-full border py-1.5 pl-9 pr-14 text-left text-xs transition sm:flex"
              style={{
                backgroundColor: "var(--app-surface-alt)",
                borderColor: "var(--app-border)",
                color: "var(--app-text-muted)",
              }}
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2" />
              <span className="truncate">{messages.shell.searchPlaceholder}</span>
              <kbd
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: "var(--app-surface)",
                  borderColor: "var(--app-border)",
                  color: "var(--app-text-muted)",
                }}
              >
                ⌘K
              </kbd>
            </button>
          </div>

          {/* Right Controls: Connect Bank, Language, Privacy Eye, Notifications Bell, + Add */}
          <div className="flex items-center gap-2">
            <Link
              href="/extensions/settings#banking"
              className="hidden items-center gap-1.5 rounded-full bg-neutral-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:opacity-90 dark:bg-white dark:text-[#111211] sm:inline-flex"
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>{locale === "nl" ? "Bank koppelen" : "Connect bank"}</span>
            </Link>
            {/* NL / EN Language Switcher */}
            <div
              role="group"
              aria-label={messages.shell.languageLabel}
              className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[11px] font-medium dark:border-[var(--app-border)] dark:bg-[var(--app-surface-alt)]"
            >
              <button
                type="button"
                onClick={() => setLocale("nl")}
                className={`rounded-md px-2 py-1 transition ${
                  locale === "nl"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                NL
              </button>
              <button
                type="button"
                onClick={() => setLocale("en")}
                className={`rounded-md px-2 py-1 transition ${
                  locale === "en"
                    ? "bg-white text-slate-900 shadow-xs dark:bg-[var(--app-surface-elevated)] dark:text-white"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                EN
              </button>
            </div>

            {/* Privacy Toggle */}
            <button
              type="button"
              onClick={() => setHideAmounts(!hideAmounts)}
              title={messages.shell.privacyToggleLabel}
              aria-label={messages.shell.privacyToggleLabel}
              aria-pressed={hideAmounts}
              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                hideAmounts
                  ? "bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
              }`}
            >
              {hideAmounts ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>

            {/* Notifications Bell */}
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                title={messages.shell.notificationsLabel}
                aria-label={messages.shell.notificationsLabel}
                className="relative flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-[var(--app-surface-elevated)] dark:hover:text-slate-200"
              >
                <Bell className="h-4 w-4" />
                {notifications.length > 0 && (
                  <span className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                  <div className="flex items-center justify-between pb-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {messages.shell.notificationsLabel}
                    </span>
                    <Link
                      href="/extensions/settings"
                      onClick={() => setNotificationsOpen(false)}
                      className="text-[11px] font-medium text-blue-600 hover:underline dark:text-[var(--app-accent-text)]"
                    >
                      {messages.shell.notificationsSettingsLink}
                    </Link>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-500 dark:bg-[var(--app-surface-alt)] dark:text-slate-400">
                      {messages.shell.notificationsEmpty}
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-1.5 overflow-y-auto">
                      {notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.href}
                          onClick={() => setNotificationsOpen(false)}
                          className="block rounded-lg bg-slate-50 p-2.5 text-xs transition hover:bg-slate-100 dark:bg-[var(--app-surface-alt)] dark:hover:bg-[var(--app-surface-elevated)]"
                        >
                          <div className="font-semibold text-slate-800 dark:text-slate-100">
                            {locale === "nl" ? n.titleNl : n.titleEn}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {locale === "nl" ? n.detailNl : n.detailEn}
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Primary + Toevoegen / + Add Dropdown */}
            <div className="relative" ref={addMenuRef}>
              <button
                type="button"
                onClick={() => setAddMenuOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm transition hover:opacity-90"
                style={{
                  backgroundColor: "var(--app-accent)",
                  color: "#0b110d",
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{messages.shell.addButton}</span>
                <ChevronDown className="h-3.5 w-3.5 opacity-80" />
              </button>

              {addMenuOpen && (
                <div className="absolute right-0 z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-[var(--app-border)] dark:bg-[var(--app-surface)]">
                  <Link
                    href="/extensions/beleggingen"
                    onClick={() => setAddMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <Briefcase className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <span>{messages.shell.addManual}</span>
                  </Link>
                  <Link
                    href="/extensions/import"
                    onClick={() => setAddMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-[var(--app-accent-text)]" />
                    <span>{messages.shell.addImportTransactions}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setAddMenuOpen(false);
                      setSimulatorOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <Calculator className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{messages.shell.addSimulateSale}</span>
                  </button>
                  <a
                    href={pdfHref}
                    download
                    onClick={() => setAddMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-[var(--app-surface-elevated)]"
                  >
                    <FileDown className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <span>{messages.shell.addExportPdf}</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8">
          {children}
        </main>

        <footer
          className="border-t py-3.5 text-center text-[11px]"
          style={{
            backgroundColor: "var(--app-surface)",
            borderColor: "var(--app-border)",
            color: "var(--app-text-muted)",
          }}
        >
          {messages.disclaimer.notTaxAdvice}
        </footer>
      </div>

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
      />

      <SaleSimulatorModal
        open={simulatorOpen}
        onClose={() => setSimulatorOpen(false)}
      />
    </div>
  );
}
